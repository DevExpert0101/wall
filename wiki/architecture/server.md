# Server (API routes and `src/lib`)

> Last mapped: 2026-12-02 at commit `f14a93d`. Known bugs found here are in [../issues.md](../issues.md).

## API routes (`src/app/api/**`)

**PAW** = `protectAnonymousWrite` (`src/lib/abuse/protect.ts:24`). It applies the IP rate limit, then `ensureAnonymousUser` (`requireAnonymousUser` for verify), then the user rate limit. In simulation it returns `{id:"local-sim"}` and skips all of this. Limits per action: `src/lib/abuse/keys.ts:15-29`. The `strictBot` ops switch halves the IP and user limits for preflight and reactions.

| Route | Method | Purpose | Guard |
|---|---|---|---|
| `publish/preflight` | POST | Validate and moderate text before the wallet opens | `assertPublishOpen`, PAW |
| `publish/intent` | POST | Payment intent plus Wall Key | PAW |
| `publish/verify` | POST | Verify a finalized on-chain payment, then `publish_paid_message` | PAW, needs an existing session |
| `payments/maintain` | GET | Reconcile deposit sweeps and check newly expired addresses | `CRON_SECRET` bearer token |
| `claim/challenge` | POST | One-time challenge cookie | `rateLimitClaim` |
| `claim` | POST | Prove ownership of #N with the Wall Key. Optional `edition` names a sealed past Wall (ISSUE-006) | Challenge, lockout (8 per IP across Walls / 5 per message **per Wall** in 15 min, ISSUE-031) |
| `claim/prize` | POST | Winner submits email or wallet | Claim-session cookie with `won=true` |
| `react` | POST | 🔥 | `assertReactOpen`, PAW, velocity heuristics record operator signals |
| `report` | POST | Report a message | PAW. Simulation stores reports in `.thewall-local` (ISSUE-010); an unknown message gives 404 |
| `feedback` | POST | Visitor feedback | PAW |
| `analytics` | POST | Analytics event | IP limit 30/min (`ABUSE_LIMITS.analytics`, ISSUE-009) |
| `session` | GET/POST | Peek at / create the anonymous Supabase session | Session IP limit |
| `event` | GET | Event snapshot | public, `s-maxage=3` |
| `messages` | GET | Feed, search, `edition=`, `mix=1` (spectator weave on rising) | public |
| `messages/[number]`, `messages/pulse`, `messages/random` | GET | Single message, live counts plus the beat, random human | public |
| `monument` | GET | Monument catalog | public |
| `certificate` | POST `{token}` | Private certificate by Wall Key. GET is refused with 405 so the key never travels in a URL (ISSUE-014) | IP limit, `no-store` |
| `creatives` | GET | OG/share images | public |
| `oembed`, `remind` (.ics), `health` | GET | | public |
| `simulate` | GET/POST | Local-mode controls | 404 unless simulation. POST also requires admin |
| `admin/*` | | login/logout/me/event/moderate/reports/search/payments/stats/health/audit | `requireAdmin` (`src/lib/auth.ts:72-112`) |

**Admin auth:** the local admin cookie is checked first (`src/lib/admin/local.ts`). Otherwise the caller must be a Supabase user who is in `admin_users` or on the `ADMIN_EMAILS` allowlist; allowlisted users are auto-upserted into `admin_users`.

**Proxy** (`src/proxy.ts`): sets the CSP nonce, refreshes the Supabase cookie and adds security headers. Its matcher **excludes `api/`**.

## Publish flow

1. **Preflight**: `preflightMessage` (`src/lib/publish/preflight.ts:34`) runs `validateMessage`, the rule-based moderation (`src/lib/moderation/rules.ts`, with homoglyph folding in `fold.ts`) and a duplicate-text check. A "flagged" result (for example a URL) can still pay.
2. **Intent**: `assertProductionEnv()` first (a misconfigured Vercel production refuses with 503, ISSUE-022). Then Zod validates the body, then PAW, preflight again and `assertPublishOpen`. `createWallKey()` (`src/lib/crypto.ts:33`) makes an `XXXX-XXXX-XXXX-XXXX` key and only its sha256 is stored in `payment_intents.claim_secret_hash`. The plaintext Wall Key is returned **once** and the client keeps it in localStorage (`src/lib/ownership/store.ts`).
3. **The client pays** exactly 1.00 USDT or USDC on BNB Smart Chain to a fresh per-checkout address (`src/lib/payment/browser.ts`). The browser checks the wallet's active chain and expiry just before sending. It keeps the transaction ID through reloads and expiry until it can show an outcome.
4. **Verify** (`src/app/api/publish/verify/route.ts`):
   1. Ownership check. If the intent is already fulfilled, return that message (`recovered`).
   2. `assertIntentFulfillable` (`src/lib/payment/fulfillment.ts:41`).
   3. `BscStablecoinProvider.verify` uses `loadOnchainStablecoinPayment` to check the RPC chain ID and the receipt against the canonical finalized chain. `evaluatePaymentProof` checks the accepted token, exact 18-decimal amount, per-checkout recipient and timestamp.
   4. Close policy (`src/lib/payment/close-policy.ts`): a payment after close returns `PAID_AFTER_CLOSE` (409). There is **no automatic refund**.
   5. Moderation again, then the `publish_paid_message` RPC (atomic numbering).
   6. A "flagged" status is applied in a **separate** update after the RPC (not atomic).
5. **Afterwards**: the certificate is at `POST /api/certificate` (there is no `/certificate/[key]` page; removed in ISSUE-030) with `{token: <WallKey>}` in the body. To claim: challenge cookie, then `POST /api/claim`, then a claim-session cookie, then `/api/claim/prize` if the message won.

The deposit watcher records gas, fee and treasury transaction hashes before waiting for receipts. It reconciles those hashes on retries and retains encrypted keys for recovery. See [production payment configuration](../../DEPLOYMENT.md#3-payments-usdtusdc-on-bnb-smart-chain).

## Local / simulation mode vs Supabase mode

- **Switch** (`src/lib/env.ts:125-133`):
  - `isSimulation()` is forced false when `VERCEL_ENV=production` and Supabase is configured.
  - Otherwise `NEXT_PUBLIC_SIMULATE_LIVE` / `SIMULATE_LIVE` decides.
  - With neither set, simulation is on whenever the Supabase URL or anon key is missing.
  - `SIMULATE_ARCHIVE` starts the Wall already frozen.
- **Pattern**: nearly every data function branches on `isSimulation() || !hasSupabaseConfig()` and routes to `src/lib/data/simulation.ts` (about 1500 lines).
- **Simulation state**:
  - Held in module-level maps and persisted to `.thewall-local/state.json`.
  - Persistence is skipped in tests and on Vercel.
  - The file is reloaded when its mtime changes.
  - The cookie `thewall-sim-closed` syncs the "closed" state across isolates (`src/lib/data/simulation-session.ts`).
- **IDs and payments**:
  - Event id `local`; sealed editions are `local-NNN`.
  - Fake payment id = `0x + sha256("thewall:sim:" + intentId)`.
- **Local admin** (`src/lib/admin/local.ts`):
  - Active only when simulation is on and Supabase is absent.
  - Credentials come from `ADMIN_LOCAL_EMAIL` / `ADMIN_LOCAL_PASSWORD`, defaulting to `admin@thewall.local` / `thewall-local-admin`.
- **Page loader** `src/lib/data/load.ts`: `loadEvent` falls back to the simulated event on a CONFIG error. It also provides the spectator mix, `loadVictorRace`, the witness and the monument loaders.

## Event lifecycle

- **Phase** (`src/lib/event/state.ts:23`), first match wins:
  1. `archivedAt <= now` gives archived.
  2. `finalizedAt` is set and `now >= endsAt` gives archived.
  3. `now < startsAt` gives upcoming.
  4. `now < endsAt` gives live.
  5. Otherwise finalizing ("Closed for review").
- **Writes** require phase live **and** `endsAt > now` (`assertWritesOpen`).
- **Kill switches**: `events.configuration.ops` (`publishEnabled`, `reactEnabled`, `strictBot`), handled in `src/lib/ops/controls.ts`.
- **Snapshot** (`src/lib/data/event.ts`):
  - `resolveOpenEventSlug` returns the newest event that is not finalized with `ends_at > now`, otherwise `NEXT_PUBLIC_EVENT_SLUG`.
  - It is cached for 3 s per isolate.
  - `finalize:true` is **never passed**, so nothing finalizes automatically. An admin has to press Finish.
- **Admin control**: `applyAdminEventControl` (`src/lib/admin/event-control.ts:264`) handles start, finish, openNext, ops, save and reset.
  - Finish on a live Wall sets `ends_at = now` (the Wall enters finalizing).
  - Finish on a finalizing Wall needs the typed phrase FINISH. It runs the `finalize_event_rankings` RPC, then `sealFinalizedEdition`.
  - openNext inserts slug `${slug}-${edition}`. An operator can open the next edition while an empty closed Wall remains under review. The admin can later finish that earlier edition by Wall number.
- **Seal** (`src/lib/archive/seal.ts`):
  1. If `sealed_archives` already has this Wall's bytes (a retry), reuse them.
  2. Otherwise load the ledger, run `buildCanonicalArchive` (`thewall.archive.v1`, sorted JSON, sha256 plus a merkle root), and store the exact bytes (`storeFrozenArchive`, write-once).
  3. Persist the hashes (write-once: `.is("archive_hash", null)`).
  4. Optionally POST to the replica and proof webhooks.
- **Serving a sealed archive** (`loadPublicArchive`, `src/lib/data/editions.ts`): it reads the frozen bytes and re-hashes them (`readFrozenArchive`). Sentences removed after the seal (`removedAfterSeal`) are withheld from `/download`, which then sets `X-Archive-Redacted-After-Seal`. `/verify` checks the frozen copy, so post-seal moderation never breaks the seal (ISSUE-012).

## Domain concepts

- **Wall Key**:
  - The only proof that someone wrote a sentence; it cannot be recovered.
  - Normalization folds O/0 and I/L/1. Legacy 64-hex tokens are still accepted.
  - It also unlocks the certificate.
- **Claim**: a challenge cookie (10 min, single-use), then a constant-time hash compare, then a session cookie `{messageId, publicNumber, won}`. Attempts are logged to `claim_attempts` with a hashed IP.
- **Winner / Victor**:
  - The winner is `final_rank === 1`: the most 🔥, ties going to the earliest publish, then the lowest number.
  - **Living Victor**: a message removed before Finish cannot win. A removal after the seal only redacts the text.
  - The live race is `loadVictorRace` (top 3 living by hot).
- **Monument**:
  - A permanent cross-edition canvas with one Victor per sealed Wall.
  - Created only by `finalize_event_rankings`.
  - Plot placement comes from `monument_plot` (SQL) and `src/lib/monument/canvas.ts`, which must stay identical.

## Ranking (`src/lib/ranking.ts`)

- **Rising** is clamped to [0, 8] and becomes Hot after close (`src/lib/wall/feed.ts:8`).
- **Hot** is ordered like SQL finalize.
- Gems, Final hour and Random are documented in the README.
- The spectator weave is in `src/lib/wall/mix.ts`.

## Abuse

- **Rate limits**: in-memory in local mode; in Supabase mode the `consume_rate_limit` RPC, which fails closed with 503.
- **IP hashing**: peppered with the Supabase service role key. The IP is the first `x-forwarded-for` entry.
- **Reaction integrity** (`src/lib/reactions/integrity.ts`): per-isolate in-memory heuristics record suspicious reaction patterns for operators.

## Env vars

- **Public**:
  - `NEXT_PUBLIC_SITE_URL`
  - `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `NEXT_PUBLIC_EVENT_SLUG`
  - `NEXT_PUBLIC_BASE_NETWORK`
  - `NEXT_PUBLIC_TREASURY_ADDRESS`
  - `NEXT_PUBLIC_SIMULATE_LIVE` / `NEXT_PUBLIC_SIMULATE_ARCHIVE`
- **Server**:
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `BASE_TREASURY_ADDRESS`
  - `BASE_NETWORK`
  - `BASE_RPC_URL` / `BASE_BUNDLER_URL`
  - `ADMIN_EMAILS`
  - `ADMIN_LOCAL_EMAIL` / `ADMIN_LOCAL_PASSWORD`
  - `PAYMENT_INTENT_TTL_SECONDS`
  - `ERROR_WEBHOOK_URL`
  - `ARCHIVE_REPLICA_WEBHOOK_URL` / `ARCHIVE_PROOF_WEBHOOK_URL`
  - `MONUMENT_*`
- **Validation**: the schemas are in `src/lib/env.ts:38-82`. The public and server treasury and network values must match. The production contract is in `src/lib/env/production.ts`, but `assertProductionEnv` is **never called**; instrumentation only logs.
