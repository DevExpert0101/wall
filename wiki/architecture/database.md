# Database (Supabase / Postgres)

> Source of truth: `supabase/migrations/*.sql` (apply in filename order). Last mapped: 2026-12-02 at commit `f14a93d`.
> Update this page whenever a migration is added.

## Rules of thumb

- **All writes go through the server with `service_role`.** Public clients (anon/authenticated) cannot write any table.
- **There is no status column on events.** The phase comes from `now()` compared with `starts_at` / `ends_at` / `finalized_at` / `archived_at` (`event_phase()` in SQL, `deriveEventPhase()` in `src/lib/event/state.ts`).
- **No cron job.** Writes close because `assert_event_live` checks the clock. `finalize_event_rankings` runs lazily (from `src/lib/data/event.ts:75`) or from admin (`src/lib/admin/event-control.ts:329`).
- **The product rule is 140 graphemes; the database allows 560 chars.** The 140 limit is enforced only in the app.

## Migrations

| File | Adds |
|---|---|
| 20260813120000_extensions | `pgcrypto` (failure ignored for PGlite) |
| 20260813120001_tables | 14 core tables |
| 20260813120002_indexes | Read-path indexes |
| 20260813120003_functions | `public_messages` view, counter trigger, `event_phase`, `assert_event_live`, `consume_rate_limit`, `publish_paid_message`, `add_fire_reaction`, `finalize_event_rankings` |
| 20260813120004_rls | RLS on all tables, grants, Realtime publication |
| 20260813200010_admin_moderation | `moderate_message`, `review_report` RPCs |
| 20260813210000_security_hardening | Triggers to freeze intent terms and check the text hash |
| 20260813220000_perf_read_paths | `wall_pulse`, `hour_reaction_counts` |
| 20260814120000_wall_key_claims | Wall Key: `claim_secret_hash`, `message_claims`, `prize_nominations` |
| 20260815010000_editions | `edition_number`, winner and archive-proof columns on events |
| 20260815160000_visitor_feedback | `visitor_feedback` table |
| 20260816120000_redact_message_events | Moderation also redacts `public_message_events` |
| 20260816130000_rising_hour_minutes | `hour_minutes` (distinct minutes) for Rising |
| 20260816140000_claim_security | `claim_challenges`, `claim_sessions`, `claim_attempts`; contact-email prize option |
| 20260816150000_reaction_integrity | Reaction idempotency key, `reaction_signals` |
| 20260816160000_viral_load | Covering reactions index; no row lock in `add_fire_reaction` |
| 20260816170000_wall_pulse_latest | `wall_pulse` returns `latest_public_number` |
| 20260816180000_admin_ops | `admin_ops_actions` audit table; ops keys in `events.configuration.ops` |
| 20260816190000_monument | Monument: `monument_state`, `monument_entries`, view; finalize seals the Victor |
| 20260816200000_monument_canvas | Canvas geometry, `monument_plot()` |
| 20260816210000_monument_onescreen | 1440×900 canvas, 280×160 cells, hash-scatter plots |
| 20260822170000_living_victor | Finalize skips removed messages when ranking |
| 20261202120000_monument_grows | No default capacity cap; `monument_plot` stacks screen-height bands (plot p lands on band (p-1)/25). Fixes ISSUE-002 |
| 20261202130000_monument_entries_private | Revokes anon/authenticated SELECT on raw `monument_entries` and drops its public-read policy. Fixes ISSUE-004 |
| 20261203120000_sealed_archives | `sealed_archives`: exact archive bytes per sealed Wall. Private (service_role only) and write-once (trigger). Fixes ISSUE-012 |
| 20261203130000_reaction_signals_no_ip | Fixes the `reaction_signals.subject` guard: refuses IPv4/IPv6/Wall Key (ISSUE-016) |
| 20261203140000_rate_limits_prune | `prune_rate_limits(max)` plus an index on `window_start`; `consume_rate_limit` prunes on ~0.5% of calls (ISSUE-019) |
| 20261203150000_author_names | Optional `author_name` (≤40, trimmed, no control chars) on `payment_intents` (frozen) and `messages` (copied by trigger `messages_copy_author_name`); `public_messages.author_name` (null once removed) |

## Tables

| Table | Purpose |
|---|---|
| `events` | One Wall edition. Timestamps, `configuration` jsonb (ops: `publishEnabled`, `reactEnabled`, `strictBot`), `edition_number` (trigger, unique), `winning_message_id`, `archive_hash`/`merkle_root`/`archive_uri`/`proof_tx`, theme fields, `monument_entry_id` |
| `event_counters` | `next_message_number`, totals. Changed only by RPCs |
| `sealed_archives` | The exact sealed archive JSON (`text`), `archive_hash`, `merkle_root`. One row per sealed Wall. Write-once, service_role only |
| `payment_intents` | Checkout. Amount 1 USDC, network, recipient, status (`created`/`expired`/`fulfilled`/`cancelled`), `claim_secret_hash`. Terms are frozen by trigger |
| `payments` | Verified on-chain transfers. `transaction_hash` UNIQUE (no replay) |
| `messages` | Sentences. `(event_id, public_number)` unique, `text_hash` = sha256(text) (trigger), `removed_at`/`removal_reason_code`, `final_rank` |
| `reactions` | One 🔥 per user per message, plus an idempotency key |
| `message_ownership` | Wall Key hash per message (used by claims) |
| `message_claims` | Duplicate of the Wall Key hash. **Never read by the app** |
| `prize_nominations` | Winner payout: a USDC address or a contact email |
| `reports` / `moderation_actions` | User reports and the admin audit log |
| `admin_users` | Operator identities (or use `ADMIN_EMAILS`) |
| `rate_limits` | Fixed-window counters. Pruned in passing by `prune_rate_limits` (windows older than a day, ISSUE-019) |
| `analytics_events` | 8 allowed event names |
| `public_message_events` | Public-safe copy of new messages (in the Realtime publication, but the app polls instead) |
| `payment_failures` | Verify failures |
| `visitor_feedback` | Private notes from visitors |
| `claim_challenges` / `claim_sessions` / `claim_attempts` | Claim-flow security (nonces, sessions, attempt log) |
| `reaction_signals` | Abuse signals (`ip_burst`, `session_farm`, ...) |
| `admin_ops_actions` | Audit of ops toggles and event edits |
| `monument_state` | Singleton: next number, optional `capacity` cap (null = unlimited), geometry of one screen |
| `monument_entries` | One per sealed Wall: the Victor sentence snapshot and its plot position |

Views (both run as the owner): `public_messages` (redacts removed text) and `public_monument_entries` (redacts removed Victors).

## RPCs (all `service_role` only)

| Function | Current def | What it does | Caller |
|---|---|---|---|
| `publish_paid_message` | `20260814120000_wall_key_claims.sql:81` | Locks the intent, checks the Wall Key hash, status, expiry, recipient, amount, network and that the event is live; inserts the payment, assigns the next number, inserts the message, ownership and claim rows and the public event | `src/app/api/publish/verify/route.ts:153` |
| `add_fire_reaction` | `20260816160000_viral_load.sql:9` | Idempotent 🔥; increments the counts | `src/app/api/react/route.ts:69` |
| `finalize_event_rankings` | `20261202120000_monument_grows.sql` | Ranks living messages, sets the winner, `finalized_at` and `archived_at`, and seals the Monument entry. Idempotent | `src/lib/data/event.ts:75`, `src/lib/admin/event-control.ts:329` |
| `moderate_message` | `20260816120000_redact_message_events.sql:4` | Remove or restore, with redaction and audit | `src/lib/admin/actions.ts:75` |
| `review_report` | `20260813200010_admin_moderation.sql:78` | Dismisses a report | `src/lib/admin/actions.ts:139` |
| `wall_pulse` | `20260816170000_wall_pulse_latest.sql:4` | Live totals and counts for up to 48 ids | `src/app/api/messages/pulse/route.ts:63` |
| `hour_reaction_counts` | `20260816130000_rising_hour_minutes.sql:6` | Rising inputs | `src/lib/data/messages.ts:162` |
| `consume_rate_limit` | `20260813120003_functions.sql:83` | Fixed-window counter | `src/lib/data/rate-limit.ts:35` |
| `monument_plot` | `20261202120000_monument_grows.sql` | Hash scatter within a screen, plus `band * canvas_height`, where band = (p-1) / (cols*rows). **Must match `plotForPosition` in `src/lib/monument/canvas.ts`**; `db:verify` checks positions 1, 25, 26, 51 and 100 | finalize |

## RLS summary

- **Anon can read:** `events` (all columns), `event_counters`, `public_message_events`, and the views `public_messages` and `public_monument_entries`.
- **Anon is blocked from everything else.**

## Tests

- `npm run db:verify`: `scripts/verify-migrations.mjs` applies every migration to PGlite and checks publish, replay, reactions, finalize, moderation and anon RLS.
- `supabase/tests/*.sql`: `verify.sql` and `monument.sql` run in the script; `rls.sql` and `numbering.sql` are run by hand.
- Coverage gaps are tracked in [../issues.md](../issues.md).
