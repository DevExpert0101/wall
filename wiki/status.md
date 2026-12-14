# Current status

> Update this page at the end of every work session. Keep it short: it answers "where are we right now?"

**As of 2026-12-06 (`dev` and `main` both pushed through `662bde3`)**

## Health checks

| Check | Result | Notes |
|---|---|---|
| `npm ci` | OK | 607 packages |
| `npm run typecheck` | OK after `npx next typegen` | ENV-002 |
| `npm test` | 697 passed, 2 skipped | Home viewport, Watch focus, and Archive plaque checks |
| Engrave payment regression checks | 73 pass | 2026-12-06, after restricting settlement maintenance by network |
| `npm run lint` | 0 errors, 5 warnings | |
| `npm run db:verify` | 156 passed, 0 failed | Includes historical vote totals, duplicate requests, and access controls |
| `npm run build` | OK | 2026-12-06, production build with local simulation settings |
| Local dev smoke | OK | main pages 200 in simulation mode and against Supabase |
| Supabase project | migrations 34/34 applied | `euqxrfjgpjrcgvenvkzx`; RLS checks pass as anon (2026-12-03) |
| e2e (Playwright) | 5/5 in simulation; 4 + 1 skipped on Supabase | `e2e/journey.spec.ts` is the full lifecycle (2026-12-03, rerun after the redesign) |
| Push to GitHub | OK | origin `sacredAST/the-wall`; ask before pushing big versions |

## Launch readiness

All P0 and P1 issues (001–014) are fixed, plus P2 016, 019, 022, 024, 030 and 031. The Sunstone redesign, signed sentences, BSC payments and wall-design work are merged to `main` and pushed. Open P2: 015, 017, 018, 020, 021, 023, 025–029.

Apply these migrations to production Supabase when this ships, in order:
- `20261202120000_monument_grows.sql`
- `20261202130000_monument_entries_private.sql`
- `20261203120000_sealed_archives.sql`
- `20261203130000_reaction_signals_no_ip.sql`
- `20261203140000_rate_limits_prune.sql`
- `20261203150000_author_names.sql`
- `20261203160000_message_downs.sql`
- `20261203170000_message_views.sql`
- `20261203180000_one_vote.sql`
- `20261203190000_famous_sentences.sql`
- `20261204100000_bsc_payments.sql`
- `20261204110000_payment_deposits.sql`

## In progress

- The home explorer keeps its position when stones load and offers a stone menu. The home wall and `/words` share historical votes. The historical voting release requires `20261207180000_famous_votes.sql` in production Supabase.
- Public reading pages use Perfect Scrollbar. Chrome checks covered the edge fade, drag and keyboard navigation, vote persistence across pages, sticky header, anchors, and touch scrolling.
- The [wall and stone design guide](wall-design.md) covers the existing photographic faces, matched Daylight and Moonlight grades, and eight reusable SVG profiles. The broader responsive rollout and visual sign-off remain in progress.
- The home explorer has a fixed edge fade and a diagonal Daylight or Moonlight shaft with soft shadow breaks during pan and zoom.
- The header wordmark and theme icon use engraved lettering and a single stone surface per control.
- Opened stones show a chipped border, directional inner shading and an outer shadow in both themes.
- Sunstone redesign and the home wall explorer are on `dev`; waiting for the user to test before merging to `main`.
- Built: stone modal with 👍/👎, views, all Discovery modes, full-wall pages. Open: Firefox and real-phone testing (deferred to the team); a force push of rewritten `dev` (co-author lines removed); a pre-existing lint error in `src/lib/ui/sheet-viewport.ts`.
- The dev server is currently running in **simulation** mode for design work (`.env.local` still says Supabase). Restart with `npm run dev` to go back to the real project.
- Vercel serves production at `https://the-wall-dev.vercel.app`. Wall #2 is live through December 7 at 22:55 UTC with publishing enabled. Wall #1 remains closed for review with no published engravings.
- Production picked up `DEPOSIT_KEY_SECRET`. Supabase is healthy and the BSC mainnet RPC returns finalized blocks. The gas wallet has zero BNB, so treasury sweeps remain unfunded.
- The admin can now open the next Wall while an empty closed Wall stays under review. The earlier edition can be finished separately by Wall number.

## Next up (suggested)

1. View counts per sentence (the user wants fame to reflect "seen by others" too); today acclaim uses 🔥 only. Needs a deduped per-session view counter (DB + endpoint).
2. Redesign leftovers: `/wall` card meta (old mono caps), mobile header nav wrapping, sticky mobile CTA (old caps), dead CSS from the old hero/canvas, Victor names on the Monument (monument entries have no author yet).
3. Browser check on Supabase: Start the Wall, publish on Base Sepolia (needs a treasury address; on hold).
4. Browser check: `/monument` with more than 25 entries, admin Close for review (type CLOSE), and claiming a past Wall after openNext.
5. Remaining P2: ISSUE-028 (lint), 020 (in-memory lockout on Vercel), 015/017 (publish atomicity and key check), 021 (local admin cookie).
