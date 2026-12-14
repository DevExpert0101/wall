# THE WALL: overview

**One week. One dollar. One sentence forever.**

- The home page shows the current event Wall, which usually opens for one week. Anyone can read it. Writers can sign their sentence or stay anonymous.
- 1.00 USDT or USDC on BNB Smart Chain publishes one sentence of up to 140 graphemes.
- When the clock hits zero, the Wall goes under review. History groups the complete sealed Walls by event and shows each Wall number and Victor.
- The sentence with the most 🔥 becomes the **Victor**. The **Monument** is an explorable wall of these winning inscriptions, with the signature and event engraved on each stone.

## Stack

- Next.js 16.3 App Router: **read `node_modules/next/dist/docs/` before writing Next code** (see AGENTS.md). Middleware is now `src/proxy.ts`.
- React 19.2, TypeScript strict, Tailwind v4, Radix primitives, Zod.
- Supabase: Postgres, anonymous auth, RLS, atomic SQL RPCs.
- BNB Smart Chain deposit payments (viem) and server-side rate limits.
- Vercel serverless. The Wall closes by database time. A scheduled job handles payment deposit housekeeping.

## Two modes

| | Local / simulation | Supabase |
|---|---|---|
| Trigger | Supabase env blank, or `NEXT_PUBLIC_SIMULATE_LIVE=true` | Supabase env set (forced on Vercel production) |
| Data | In-memory, persisted to `.thewall-local/state.json` | Postgres |
| Pay | Fake in-process payment id | On-chain USDT or USDC verification |
| Admin | `admin@thewall.local` / `thewall-local-admin` | Supabase Auth user in `admin_users` or `ADMIN_EMAILS` |

## Lifecycle of one Wall

UPCOMING → LIVE → FINALIZING ("Closed for review") → ARCHIVED ("Sealed").

- The phase comes from DB time against `starts_at` / `ends_at` / `finalized_at` / `archived_at`.
- Writes close by clock alone.
- **An admin must press Finish** (type FINISH) to rank, choose the Victor, carve the Monument entry and seal the archive (hash plus merkle root).
- **Open next** creates the next edition. Choose the event, such as Christmas, and an opening time in Admin. The duration defaults to one week and can be changed for that Wall.

## Core concepts (public vocabulary in `src/lib/brand.ts`)

- **Wall Key**: shown once at checkout. It is the only proof of authorship and unlocks the certificate and claim; it cannot be recovered.
- **Ownership Receipt / Certificate**: private (by Wall Key) or public (by number).
- **Victor**: rank 1 among *living* (not removed) sentences. Ties go to the earliest publish, then the lowest number.
- **Monument**: permanent canvas with one Victor per sealed Wall.
- **Discovery sorts**: Rising, Most 🔥, New, Random, Hidden gems, Final hour. Formulas are in the README and `src/lib/ranking.ts`.

## Where to read more

- [architecture/database.md](architecture/database.md)
- [architecture/server.md](architecture/server.md)
- [architecture/frontend.md](architecture/frontend.md)
- [wall-design.md](wall-design.md) for the visual direction of walls and inscriptions
- Repo `README.md` (product rules) and `DEPLOYMENT.md` (production checklist)

## History

The project was built Aug 9 – Aug 23, 2026 (22 commits, one author). It briefly became a Vite prototype (`1405508`) and was restored to Next.js (`f3de2a1`). The last commit, `f14a93d`, is labelled "pre-publish code".
