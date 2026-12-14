# Deploy The Wall to Vercel

The Wall is a serverless Next.js app. Data lives in Supabase. Time comes from the database. There is no cron, no always-on Node process, and no local disk.

Closing the event: when `now() >= events.ends_at`, SQL and API routes refuse writes. Rankings persist lazily on the next server request. Do not add a Vercel Cron to “close” The Wall.

## 1. Production build (local check)

```bash
npm install
npm test
npm run db:verify
npm run build
```

`npm run build` must succeed before you connect Vercel. Local builds do not require live secrets. The script uses webpack (`next build --webpack`) so Windows does not hit Turbopack’s `EBUSY` rename on `server-reference-manifest.json`. Vercel runs the same `npm run build`. `next dev` writes to `.next-webpack` so it does not lock the production `.next` folder.

## 2. Supabase (production project)

Use a dedicated production project. Do not reuse local keys.

1. Create the project at [supabase.com](https://supabase.com).
2. Authentication → Providers → enable **Anonymous** sign-ins.
3. Authentication → URL configuration:
   - Site URL = `https://YOUR_DOMAIN` (same as `NEXT_PUBLIC_SITE_URL`)
   - Redirect URLs = `https://YOUR_DOMAIN/**`
4. SQL editor: run every file in `supabase/migrations/` **in filename order** (they are timestamped). Do not run a fictional `0001_init.sql`.
5. Database → Replication / Realtime: enable Realtime only on `public.public_message_events`.
6. Confirm RLS is enabled (migrations already do this). Public clients may read `events`, `event_counters`, `public_messages`, and `public_message_events` only.
7. Insert the 24-hour event row (adjust timestamps in UTC):

```sql
insert into public.events (slug, title, starts_at, ends_at, configuration)
values (
  'the-wall',
  'THE WALL',
  '2026-08-20T00:00:00Z',
  '2026-08-21T00:00:00Z',
  '{"price":"1.00","currency":"USDC","network":"base","maxGraphemes":140}'::jsonb
)
on conflict (slug) do nothing;
```

The counter row and `edition_number` are created by trigger. Do not seed fake messages or invented past editions.

8. Create the operator Auth user (email + password) and either:
   - set `ADMIN_EMAILS` to that email, or
   - insert into `admin_users (auth_user_id, email)`.

Copy from Settings → API:

| Item | Env var |
| --- | --- |
| Project URL | `NEXT_PUBLIC_SUPABASE_URL` |
| `anon` `public` key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `service_role` key | `SUPABASE_SERVICE_ROLE_KEY` (server only) |

## 3. Payments: USDT/USDC on BNB Smart Chain

| Mode | `NEXT_PUBLIC_PAYMENT_NETWORK` / `PAYMENT_NETWORK` | Tokens |
| --- | --- | --- |
| Testnet | `bsc-testnet` | faucet USDT/USDC (testnet.bnbchain.org/faucet-smart) |
| Live | `bsc` | Binance-Peg USDT and USDC (18 decimals) |

How a payment flows:

1. Checkout creates a **fresh deposit address** for that visitor and stores its key encrypted with `DEPOSIT_KEY_SECRET`. Checkout expires after 30 minutes by default or when the Wall closes, whichever comes first.
2. The visitor pays exactly **1.00 USDT or USDC** to it from any BSC wallet.
3. The server checks the RPC's chain ID and a canonical, finalized receipt. It publishes only while the original checkout and Wall remain open. The gas wallet (`PAYMENT_GAS_PRIVATE_KEY`) supplies BNB before settlement to `PAYMENT_TREASURY_ADDRESS`.
4. Settlement records each broadcast hash before waiting for its receipt, so retries can reconcile existing transfers. Deposit keys remain encrypted after expiry or settlement. Confirm a late payment with its saved transaction ID. An operator can investigate transfers outside the normal checkout flow using the retained record. Keep the existing `DEPOSIT_KEY_SECRET` with the encrypted deposit records when moving environments.

**Gas pays for itself:** each sweep keeps `PAYMENT_SWEEP_FEE` (default 0.01) of the token and sends it to the gas wallet; the treasury receives the rest ($0.99). When the gas wallet's BNB drops below `PAYMENT_GAS_MIN_BNB` (default 0.01), it swaps its collected USDT/USDC into BNB on PancakeSwap (at most 3% below the quote). Seed the gas wallet once with a little BNB (about 0.01 BNB) for the first sweeps.

Set the treasury using the server-only `PAYMENT_TREASURY_ADDRESS`. The app ignores the old `NEXT_PUBLIC_TREASURY_ADDRESS` setting and shows visitors their individual checkout address.

Housekeeping runs after every checkout and from Vercel Cron (`/api/payments/maintain`, daily at 03:00 UTC, authorised by `CRON_SECRET`; on Vercel Pro you can make it every 10 minutes).

## 4. Abuse controls

Supabase enforces rate limits per hashed client address and anonymous session. The admin's **Stricter anti-bot protection** setting halves the limits for sentence checks and reactions.

## 5. Vercel project

1. Import the Git repository in Vercel (Framework Preset: **Next.js**). If this project previously used Vite, open Settings → General and set Framework to Next.js. Clear **Output Directory** — do not use `dist`. The Next.js builder writes `.next`; `vercel.json` pins the framework.
2. Root directory: repository root. No custom server.
3. Add the canonical domain (Production). Preview URLs can stay on `*.vercel.app`.
4. Environment variables — set **Production** (and Preview for a BSC testnet preview):

### Public (client) — never put secrets here

```
NEXT_PUBLIC_SITE_URL=https://YOUR_DOMAIN
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
NEXT_PUBLIC_EVENT_SLUG=the-wall
NEXT_PUBLIC_PAYMENT_NETWORK=bsc
```

Leave `NEXT_PUBLIC_SIMULATE_LIVE` unset (or `false`) in Production.

### Server only

```
SUPABASE_SERVICE_ROLE_KEY=...
PAYMENT_NETWORK=bsc
PAYMENT_TREASURY_ADDRESS=0x...        # secret treasury
PAYMENT_GAS_PRIVATE_KEY=0x...         # gas wallet key
DEPOSIT_KEY_SECRET=...                # 32+ random characters
CRON_SECRET=...
ADMIN_EMAILS=you@example.com
PAYMENT_INTENT_TTL_SECONDS=1800
```

Optional:

```
PAYMENT_RPC_URL=https://...
ERROR_WEBHOOK_URL=https://...
```

5. Deploy Production.
6. After deploy, open:

```
https://YOUR_DOMAIN/api/health
```

Expect `"ok": true`. `HEAD /api/health` returns 200 when ready and 503 when a required check fails. The production check reads the payment schema, a finalized block from the configured RPC, and the gas wallet's BNB balance. `configurationIssues` names configuration areas that need attention.

7. Confirm:

- `/` and `/wall` load
- `/robots.txt` disallows `/admin`, `/certificate`, `/api/`
- `/sitemap.xml` lists `/`, `/wall`, `/archive`, `/about`
- `/admin/login` is reachable for operators only
- Browser CSP allows Supabase and the BSC payment RPC
- The configured RPC reports chain ID 56 and supports `eth_getBlockByNumber("finalized", false)`
- The deposit migrations through `20261204120000_deposit_sweep_fee.sql` are applied and the gas wallet has BNB. Complete a separate BSC testnet checkout and check the publish record and treasury sweep before enabling live checkout.

## 6. Canonical domain

`NEXT_PUBLIC_SITE_URL` is the canonical origin (no trailing slash). Metadata, sitemap, robots, Open Graph, and JSON-LD use it. In Vercel → Domains, attach that host to Production. Redirect `www` → apex (or the reverse) in the Vercel domain UI so it matches `NEXT_PUBLIC_SITE_URL`.

## 7. Security headers and CSP

Set in `src/proxy.ts` and `next.config.ts`:

- `Content-Security-Policy` (nonce + `strict-dynamic`)
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy`
- `Permissions-Policy`
- `Strict-Transport-Security` on Vercel production

CSP allows Supabase, the BSC and Base RPCs, Coinbase, and WalletConnect. `object-src 'none'`. `frame-ancestors 'none'`.

Certificate and admin routes are `noindex` and `private, no-store`.

## 8. Error monitoring hooks

- `src/instrumentation.ts` — `register()` logs production env problems when `VERCEL_ENV=production`. It does not throw, so a missing secret cannot 500 every request. `onRequestError` reports server failures. `/api/health` stays reachable and reports `ok: false` until the contract is complete.
- `src/lib/observability/report.ts` — logs a redacted JSON line; POSTs to `ERROR_WEBHOOK_URL` when set.
- `src/app/error.tsx` and `src/app/global-error.tsx` — client boundaries log a digest only (no exception text).

No filesystem logs. No long-running worker.

## 9. What not to add

- Vercel Cron as the close signal
- Redis, a custom WebSocket server, or disk writes under `/tmp` for product state
- `SUPABASE_SERVICE_ROLE_KEY` on any `NEXT_PUBLIC_*` variable
- Simulation flags on the Production environment

## 10. Preview vs Production

| | Preview | Production |
| --- | --- | --- |
| Network | `bsc-testnet` | `bsc` for real USDT and USDC |
| Simulation | optional | forbidden |
| `NEXT_PUBLIC_SITE_URL` | preview URL or canonical | canonical https origin |
