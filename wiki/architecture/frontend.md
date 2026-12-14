# Front end (pages, components, admin console, design system)

> Last mapped: 2026-12-02 at commit `f14a93d`. Known bugs: [../issues.md](../issues.md).

## Shell

- **`src/app/layout.tsx`**:
  - Loads 4 fonts: Geist, Geist Mono, Instrument Serif and Cinzel.
  - Injects `THEME_BOOT_SCRIPT` with the CSP nonce.
  - Wraps every page in `<SiteShell simulation>`.
- **`src/components/site-shell.tsx`**:
  - Header nav: Wall, Watch, Random, Archive, Monument, About.
  - On `/admin*` and `/watch/stream` it renders only the children.
- **`src/proxy.ts`** is Next 16's renamed middleware. It sets the CSP nonce, refreshes the Supabase session and adds headers.
- **Redirects** (in `next.config.ts`): `/live` → `/watch`, `/opening` → `/open`, `/invite` → `/open?from=invite`.

## Public pages

| Route | Main pieces | Rendering |
|---|---|---|
| `/` | `LandingHero` (countdown, monument backdrop, `PublishDialog`), preview grid of `MessageCard`, rite steps, `WitnessPlaque` (latest winner), `Faq`, `FeedbackForm` | dynamic |
| `/wall` | `WallLive` (907 lines): polls messages, pulse and event; sort tabs, search, living-wall overlay, Victor race | ISR 5 |
| `/wall/random` | `RandomMode` | ISR 5 |
| `/watch`, `/watch/stream` | `WatchDeck` (auto/rising/random/top, `?cycle=`); stream variant for OBS | ISR 5 |
| `/open` | `WaitingRoom` (pre-launch countdown, invite variant) | ISR 5 |
| `/message/[number]` (+ `/certificate`) | `MessageExhibit`, `OwnedMark`, `SharePanel`, `ReportMessage`, public certificate | ISR 5 |
| `/claim`, `/claim/[number]?edition=N` | `ClaimForm`, `WinnerAnnouncement`. `?edition` opens a sealed past Wall; the form sends `edition` for sealed Walls | noindex |
| `/archive`, `/archive/[edition]` (+ `/[number]`, `/random`, `/records`, `/verify`, `/download`, `/manifest`) | `EditionCard`, `ArchiveBrowser`, `EditionRecordBook`, `ArchiveVerifyView` | ISR 60 / 3600 |
| `/monument`, `/monument/[number]` | `MonumentIndex` → `MonumentCanvas`, `MonumentEntryView` | ISR 3600 |
| `/records`, `/about`, `/how-it-works` | Record books, intro film, 7 steps | ISR 3600 / 86400 |

In simulation mode the archive, monument and records pages call `connection()` so they render dynamically.

## Publish dialog (`src/components/publish-dialog.tsx`)

1. **write**
2. **preview**: calls `/api/publish/preflight`
3. **ticket**: the Wall Key is shown here
4. **creating**: calls `/api/publish/intent`
5. **paying**: `initiateBasePayment`
6. **confirm / pending / verifying**: calls `/api/publish/verify` with retry
7. **celebrate**, or **error**

The checkout is saved in localStorage under `thewall:checkout`, so a pending payment survives a reload.

## Admin console (`src/app/admin/(console)/*`)

The layout gates on `peekAdmin()`. Each page calls `requireAdminConsole()` (`src/lib/admin/page.ts`), which loads `loadAdminOverview()`.

| Route | Panel | Actions |
|---|---|---|
| `/admin` | `dashboard.tsx` | read-only overview and queue links |
| `/admin/wall` | `wall-desk.tsx` → `wall-controls.tsx` + `launch-ops.tsx` | Save, Start (sends theme and a changed Opens time), Close for review (type CLOSE), Finish (type FINISH), Retry seal, Reset (sim), simulation tools; ops kill switches (type OPS); a clock edit after launch requires typing CLOCK |
| `/admin/moderation` | `moderation-panel.tsx` + `confirm-dialog.tsx` | Remove, restore or dismiss, with a reason and a typed phrase |
| `/admin/payments` | `payments-panel.tsx` | Look up by #number or tx hash; recent payments and failures |
| `/admin/archive`, `/admin/inbox`, `/admin/system` | read-only panels | |

All of these send `PATCH /api/admin/event` → `applyAdminEventControl` (`src/lib/admin/event-control.ts:264`).

## Design system

- **`src/lib/design/tokens.ts`**:
  - 5 themes: limestone (default), obsidian, patina, midnight, marble.
  - 11 colour roles: void, ink, stone, raised, ash, mist, paper, bronze, ember, flame, blood.
- **`src/app/globals.css`** (about 3200 lines, Tailwind v4):
  - Per-theme CSS variables. **They must be kept in sync with `tokens.ts` by hand.**
  - `@theme inline` maps them to Tailwind.
  - Component classes (`.btn`, `.kicker`, `.inscribe`, ...).
- **`src/lib/brand.ts`** holds the public vocabulary (Wall Key, Ownership Receipt, Victor, Monument). **Never show "edition" or "token" in public copy**; say "Wall" and "Wall Key".

## Testing

- **Vitest** (jsdom): `src/**/*.test.ts(x)`, set up in `vitest.setup.ts`.
- **Scenario suites**: `src/lib/testing/suites/01-21`, with `harness.ts` for in-memory simulation and `guard.ts` to refuse production or mainnet targets. Suite 14 lives in `e2e/lifecycle.spec.ts`.
- **Playwright**: `e2e/` (smoke, lifecycle). It auto-starts `next dev` unless `TEST_BASE_URL` is set.
- **Scripts**: `scripts/qa.mjs` (invariants and db verify) and `scripts/load-report.mjs` (concurrent `/api/event`).
- Admin fetches go through `src/components/admin/request.ts` (`adminFetch`), which never rejects (ISSUE-013).
- **No component tests** for `wall-controls`, `launch-ops`, `moderation-panel`, `payments-panel`, `system-panel`, `archive-panel`, `inbox-panel` or `monument-canvas`.

## Sunstone design (2026-12-03)

- [Wall and stone design guide](../wall-design.md) specifies replacement stone-face artwork, shared SVG and HTML treatments, responsive behavior and visual sign-off.
- Themes: `daylight` / `moonlight` (`src/lib/design/tokens.ts`, CSS blocks in `globals.css`). Preference `system` | theme, applied before paint by `THEME_BOOT_SCRIPT` (`src/lib/design/theme.ts`); `ThemeSwitch` offers System / Daylight / Moonlight.
- Fonts: Fraunces (`--font-fraunces`, display and engravings), Figtree (`--font-figtree`, body), Geist Mono (numbers).
- Background: `.atmosphere` uses `--wall-image` (`public/wall-{sun,moon}.webp`) under a veil, with a sun glow or moon (`--orb-*`). Regenerate the wall background with `python scripts/generate-wall.py`. The photographic block faces use `python scripts/build-stone-faces.py`, which derives Moonlight from the corresponding Daylight pixels. Reusable outlines are available in the [SVG shape catalog](../../public/stone-faces/stone-shapes.svg).
- `EngravedWall` (`src/components/engraved-wall.tsx`, client): SVG stones from `layoutEngravedWall` (`src/lib/wall/engraved-layout.ts`). One sentence per stone, author in the corner, fame steps (`FAME_STEPS`), crowned top sentence, hover/focus light. Used by the home page (today's sentences), `/monument` (`MonumentIndex`), and `FamousWall` (home and `/words`).
- Home hero (`LandingHero`): newest Victor tablet (`latestVictor`) and Today's Wall card (clock, "Leading today", `TodayTotals`, $1).
- `/words`: all famous sentences (`src/lib/content/famous-sentences.ts`).
- The publish dialog has an optional "Sign it" field (`AUTHOR_NAME_MAX` in `src/lib/constants.ts`).
