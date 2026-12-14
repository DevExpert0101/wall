# Work log and decisions

> Newest first. One entry per work session or meaningful change. Record **what** changed, **why**, and the **commit**. Record decisions (and rejected options) so they are not re-litigated.

## 2026-12-06 · Engrave production target

- After Vercel picked up the deposit encryption key, opened Wall #2 for 24 hours and verified the live mobile checkout through the Wall Key screen. The smoke check did not send a payment. Wall #1 stayed under review. The live RPC responds, and treasury settlement still needs BNB in the gas wallet.
- Pushed `662bde3` so Wall #2 can open while the empty Wall #1 remains under review. The full test suite passed. Verified there were no mainnet deposit keys to preserve before preparing the production encryption credential.
- Deployed checkout readiness and payment recovery fixes in `2bb65cf`. Verified the canonical production origin, removed the treasury address from the public event response, and identified the checkout configuration failure as `depositEncryption`. Commit `4d9ccb7` limits maintenance to the deployment’s configured BSC network.
- The owner supplied `https://the-wall-dev.vercel.app` as the temporary production origin. Pushed payment hardening commit `9e45881` to `dev` and fast-forwarded `main`. Verified the new payment CSP on live `/engrave`.
- Live health reported missing payment and Turnstile setup, BSC testnet and a real Supabase connection. Wall #1 was closed for review.
- After the production settings changed, health reported BSC mainnet and a valid treasury format. At that point `/api/event` returned `CONFIG` for conflicting public and server treasury addresses. The checkout later stopped reading the legacy public treasury variable and dropped Turnstile.

## 2026-12-06 · Engrave payment review

- Checkout now checks wallet network and expiry at send time, retains the receipt through expiry, and verifies finalized canonical BSC receipts. Settlement persists transfer hashes and keeps encrypted keys for recovery.
- The page's content security policy now allows the two BSC RPC origins used by checkout to read wallet balances.
- The Vercel homepage listed in GitHub returned `DEPLOYMENT_NOT_FOUND` for the public health and event endpoints. Production configuration and a live payment were not verified.

## 2026-12-06 · Daylight lettering in the stone close-up

- A shaft of Daylight crosses featured stones. Diffuse and specular lighting follow the recessed letter shapes, with a little amber spill from the facets. Commit `36665ab` (merged to `main`).

## 2026-12-06 · Opened stone relief

- The stone close-up follows the selected block's outline and crop. The final treatment uses a contour border, directional inner shadows, and a cast shadow around a single textured face. The face scrolls when content exceeds the viewport. Commit `36665ab` (merged to `main`).

## 2026-12-06 · Header stone details

- Made the full theme stone clickable and moved hover feedback to its rim. The THE WALL wordmark and theme icon use a recessed cut. Commit `36665ab` (merged to `main`).

## 2026-12-06 · Home wall edge fade and lighting

- Added a fixed four-sided fade and a separate diagonal light shaft with soft shadow breaks to the home wall viewport. Daylight uses warm sunlight and haze. Moonlight uses cool light and black edges. Both layers let drag and zoom gestures pass through. Commit `36665ab` (merged to `main`).

## 2026-12-06 · Shared stone texture and SVG outlines

- Moonlight faces now derive from the existing Daylight pixels. The selected scan, crop and relief carry across theme changes.
- Added eight reusable SVG stone profiles and a side-by-side textured sheet. The [wall and stone design guide](wall-design.md) explains how to select a profile and use it with the wall's shared joints. Commit `36665ab` (merged to `main`).

## 2026-12-06 · Wall design step 1: photographic stone faces

- Following [wall-design.md](wall-design.md) step 1, replaced the generated stone faces with relit **CC0 rock scans** from Poly Haven (rock_face_03, rock_05, rock_08, quarry_wall_02; sources in `public/stone-faces/CREDITS.md`). `scripts/build-stone-faces.py` relights each from its normal + AO maps with one upper-left grazing light and grades it into Daylight (muted brown-grey sandstone, umber shadows) and Moonlight (charcoal, visible midtones); only the extreme tail is compressed so ink stays readable (daylight darkest 2%: 4.2–4.8:1, typical 6–7:1; moonlight 4.9–6.1:1). `generate-wall.py` no longer writes `stone-face-*`.
- Four faces per theme (`-1` = calmest, used for reading slabs, dialogs, the feature stone). The wall uses 12 patterns (4 kinds × 3 offsets); `faceOf(block)` gives a stone's exact crop, and the stone modal now shows **the same face**, scaled up.
- Still to do from the guide: visual review of a bare block and wall section in both themes (needs the dev server), then softening the SVG relief/bevel so it doesn't fight the photographic lighting, letter cuts per the table, and the other surfaces.

## 2026-12-06 · Wall and stone art direction

- Added the [wall and stone design guide](wall-design.md) and saved the supplied reference image in the wiki. The guide applies its staggered courses, weathered stone relief, dark joints and lit engraving to the existing Sunstone themes.
- Updated the overview to reflect optional signatures and the current payment network. Documentation change in the `dev` working tree.
- Expanded the guide after feedback that the current textures feel flat and game-like. Replacing the face artwork is the first implementation step. Added detailed guidance for shared materials, public surfaces, responsive behavior and visual review.

## 2026-12-04: payments move to USDT/USDC on BNB Smart Chain, via per-checkout deposit addresses

- **Model**: each checkout gets a fresh keypair (`src/lib/payment/deposits.ts`). The key is stored AES-256-GCM encrypted (`DEPOSIT_KEY_SECRET`) in server-only `payment_deposits` (migration `20261204110000`). The visitor pays exactly 1.00 USDT or USDC on BSC to that address from any EIP-1193 wallet (`initiateWalletPayment`: connect, switch/add BSC, pick whichever token holds ≥1, plain `transfer`). Verify reads the receipt on BSC (`loadOnchainStablecoinPayment`): one token per payment (USDT and USDC never summed), exact 10^18, right chain, recipient = this deposit, mined after checkout. Then publish, then `after()` → `sweepDeposit`: the gas wallet (`PAYMENT_GAS_PRIVATE_KEY`) tops up just enough BNB, the deposit sends the tokens to the **secret** `PAYMENT_TREASURY_ADDRESS`, and the key is erased. `claim_deposit_sweep` RPC prevents double sweeps (stuck >10 min may be reclaimed).
- **Expiry**: checkouts live 30 min (`PAYMENT_INTENT_TTL_SECONDS`). `maintainDeposits` (after each checkout + Vercel Cron `/api/payments/maintain` every 10 min with `CRON_SECRET`) sweeps paid/failed deposits, erases keys of expired empty ones, and sweeps late payments before erasing.
- **DB**: migration `20261204100000_bsc_payments.sql` allows networks bsc/bsc-testnet and currency USD (old base/USDC rows stay valid). Both applied to Supabase dev.
- **Settings**: `PAYMENT_NETWORK` / `NEXT_PUBLIC_PAYMENT_NETWORK` (bsc | bsc-testnet), `PAYMENT_TREASURY_ADDRESS`, `PAYMENT_GAS_PRIVATE_KEY`, `DEPOSIT_KEY_SECRET`, `CRON_SECRET`, `PAYMENT_RPC_URL`. `NEXT_PUBLIC_TREASURY_ADDRESS` must be unset (production refuses it). BASE_* settings and `@base-org/account` are gone.
- Testnet tokens: official BNB faucet USDT `0x3376…4dDd`, USDC `0x6454…8930` (18 decimals).
- Tests ported to BSC (a helper agent found two real bugs, both fixed: verify still required currency "USDC"; the test guard did not block `bsc` mainnet). 688 pass; db:verify 149.
- **Option A (gas pays for itself)**: each sweep sends `PAYMENT_SWEEP_FEE` (default 0.01, max 0.10) of the token to the gas wallet and the rest to the treasury; `refillGasIfLow` swaps the gas wallet's collected USDT/USDC to BNB on PancakeSwap V2 (router 0x10ED…024E mainnet / 0xD99D…50D1 testnet, ≤3% slippage) when its BNB < `PAYMENT_GAS_MIN_BNB` (0.01). Migration `20261204120000_deposit_sweep_fee.sql` (fee_atomic, fee_tx), applied.
- Local `.env.local` set to bsc-testnet with a newly generated testnet gas wallet `0x937394282CcEfb57657DD3Ca2F56fABeeB33842E` (needs test BNB). Dev server now runs against Supabase (not simulation).

## 2026-12-03 (release): dev force-pushed (co-author lines removed) and main fast-forwarded to 4856b12

## 2026-12-03 (db famous): famous sentences in the database; zoom limit; minimap flash; buttons

- **Famous sentences in the DB**: `public.famous_sentences` (id, text, author, source, style, `tags` default `{famous, from-history}`, position), public read-only via RLS, seeded with all 167 by migration `20261203190000_famous_sentences.sql`, generated from the bundled list by `scripts/generate-famous-migration.mjs` (re-run after editing the list; upserts). `loadFamousSentences()` (`src/lib/data/famous.ts`) reads rows tagged famous+from-history; the bundled list is only the fallback (simulation, no DB, DB error). Home and /words use it. Applied to Supabase dev; db:verify 149.
- **Zoom limit**: wheel/pinch/buttons go through `zoomAround`, which does nothing at a limit (before, zoom-out past the floor re-centred the view and the wall crept, looking like page scroll).
- **Minimap**: a found stone's tile flashes and its pin pulses with the wall flash.
- **Buttons**: one state language for all stone buttons (hover rise + glow, pressed sink, disabled worn/faded, focus inner rim); Send the note is an amber lit stone with gold capitals.
- History rows always fill six columns; margins from 900px. Home is an exact viewport column; page-level wheel blocked on home.

## 2026-12-03 (big wall): unlimited wall, stable loading, spiral, Random, map drag, inner-shadow engraving

- **Loading**: pages arrive in the server's order (vote/fame order) and the wall keeps that order (`rankBy: "order"`), so later pages rank lower and settle outside. Short orders (Rising = 🔥 in the last hour, Gems, Final hour) continue with the rest of the day (`TAIL_SORT`: hot/new). Pages load continuously while idle (every 1.6s, ≥0.9s apart), never mid-gesture: loaded sentences wait in a buffer while the visitor drags/pinches/wheels/glides or drags the map, and join when they let go, re-anchored on the nearest stone. Votes/views during a visit update the modal only, not the layout. Fame (`acclaimOf`) is an absolute scale (`ACCLAIM_FULL` = 600), so sizes never change as more loads. Wall width steps ×1.5. Measured: 68/68 stones in view stayed put across 3 page loads.
- **No size limit** (`MAX_LOADED` = ∞); only stones near the view are drawn (900px tiles) once a wall passes 260 stones. First page 50.
- **Start zoom by page width** (`startZoomFor`: phones 0.5, tablets 0.54, desktop width/3200 in [0.45, 0.62]); the wall reaches 1.7× past the first view in every direction.
- **Layout**: per-course counter-clockwise order (above the centre right→left, below left→right, courses alternating outward); at most two tall stones per course, scattered off-centre with room between them. **Random** has no centre or tall stones and shuffles today's and famous words across the whole wall.
- **Home controls**: the wheel zooms anywhere over the wall (buttons and map included) and the page never scrolls; the minimap's view window can be dragged; found stones (search/Navigate/Random) flash along their edge ~2s, then nothing.
- **Engraving**: a true inner shadow via SVG filters (`src/components/engrave-filters.tsx`), seven sizes, depth ≈ 5% and blur ≈ 3.5% of the letter size; the wall picks one per stone (`data-cut`). Daylight ink is a deep stone brown (#3b2410) so the groove shows.
- Fields don't light up on focus (they sink a little deeper). Engrave in the nav is upright. 56 more famous sentences (167). Practice crowd: `SIMULATE_CROWD=400`.
- One vote per sentence: migration `20261203180000_one_vote.sql` (applied).

## 2026-12-03 (end): one vote per sentence, deeper engraving, larger famous words

- **One vote each**: migration `20261203180000_one_vote.sql` adds triggers so a visitor can give a sentence 👍 (🔥) or 👎, never both (`already_voted` → `ALREADY_VOTED`, 409). Simulation mirrors it. The modal locks both buttons after a vote; the chosen one is lit, pressed in and ticked ("You kept it ✓" / "You wore it down ✓"), the other greyed. db:verify 147. Applied to Supabase dev.
- **Engraving**: every wall sentence has a deeper cut (stronger dark edge above, lit lip below). Famous wall letters are solid gold/moonlight with a dark cut above, a lit lip and a glow. Clipped-gradient letters rendered muddy at desktop zoom, so those stay on large HTML headings and the modal only.
- Famous sentences fill about 90% of their stone (`fitSize`: 95% width, 92% height, up to 6×).

## 2026-12-03 (final): thin joints, taller navbar, famous words fill their stone

- Joints: 1px gaps and shallower edge curves (`scripts/generate-edge-masks.py`, band 5px).
- Navbar stones are 4rem tall on desktop (3.1rem on phones).
- `fitSize()` in `engraved-layout.ts` sets the centre and tall stones' font as large as fits their text box (88% width, 80% height, never breaking a word, at most 4.2×). The carved per-line shading is only on large HTML headings and the modal; the small wall letters keep the plain gold glow (carving blurred them at phone zoom).

## 2026-12-03 (latest): glows on letters, carved lit headings, contrasting mortar

- Hover/focus/fame light is now an outer glow on the letters (`--text-glow`), never a circle or radial patch on the stone (the SVG `.stone-glow` circle and `.stone-aura` ellipse are gone; HTML hovers no longer paint radial gradients).
- Large lit words (feature headings, famous stones, the modal's famous sentence) are carved: per-line inner shadow at the top of the letters, light lower lip (background tiled `1lh`), dark rim above, lit edge below (`--carve-*`).
- Mortar is never the stones' colour: `--mortar-base` (#24180b by day, black by night) over the stone grain with a soft light-to-shadow gradient and a faint sheen, in HTML and in the SVG wall. Bevels are only soft blurred shading (no straight 1px lines inside curved stones), which also fixes the History | About joint.

## 2026-12-03 (late night): spline edges for every browser, no co-author lines

- **Edges**: HTML stones and buttons now have smooth spline edges, not zigzags: four SVG mask layers per stone (top/bottom/left/right periodic curves, 240px period, 8px band), intersected (`mask-composite: intersect`), so corners are cut by both curves and the bright bevel no longer shows as white specks. Generated into `src/app/stone-edges.css` by `scripts/generate-edge-masks.py`. Standard mask layers, so Firefox is covered too (not yet tested there: Firefox testing is deferred to the user's team). Joints are 1px; bevels softer.
- **Git**: the `Co-Authored-By: Claude` line was removed from every commit on `dev` (`git filter-branch --msg-filter`; trees unchanged; backup branch `backup/before-trailer-cleanup`). No co-author lines from now on. `origin/dev` still has the old messages until a force push.
- Phones: the second nav course fills the width; SHOW ME ANOTHER HUMAN stays on one line.

## 2026-12-03 (night): views, Discovery modes in the nav, full-wall pages, split stone, rough edges

- **Views** ("seen by others"): migration `20261203170000_message_views.sql` (`messages.view_count`, private `message_views` keyed by salted IP hash per day, RPC `add_message_view`), `/api/view` (rate limited, no session). Counted when a stone opens in the modal or a message page loads. Feeds acclaim; never the Victor. Applied to Supabase dev; db:verify is 145.
- **Discovery** (README): all six orders (Rising default, Most 🔥, New, Random with a per-visit salt, Hidden gems, Final hour) are chosen from **one mode stone in the navbar** that opens a menu (`src/components/nav-modes.tsx`, shared store `src/lib/wall/wall-mode.ts`); on another page it switches and goes home. Number search (`#4291`). SHOW ME ANOTHER HUMAN (Random Mode) draws an unseen sentence by number (`sessionStorage` seen list) and opens it.
- **Pages are full wall**: no background anywhere. Non-stone pages sit on one great stone (`.stone-frame > .stone-tablet.on-stone`, `on-stone` re-tunes tokens); the footer is the bottom course. About/Engrave/History use `StonePage` with margin columns of plain stones (`src/components/stone-margin.tsx`). Spacer stones fill the navbar's outer ends at ≥1400px.
- **Stone**: three types per theme (`stone-face-{sun,moon}[-1,-2].webp`), split-rock chips (conchoidal facets), deeper engraving (`--engrave-cut/-shade/-lip`). Every type keeps ink ≥4.4:1 on its darkest 2%.
- **Rough edges** on every HTML stone and button via `mask-border` / `-webkit-mask-box-image` with `public/stone-edge-{0,1,2}.png` (made by `scripts/generate-edge-masks.py`). Firefox lacks mask-border and shows straight edges.
- Inputs on stone are engraved hollows; buttons and choices are small stones; the writing dialog and note form are stone.

## 2026-12-03 (last): occasions and History, Rising on the home wall, rampart stone

- **Occasions** (`src/lib/content/occasions.ts`): Everyday, New Year's Day, Valentine's, Earth Day, Mother's/Father's Day, Graduation, Halloween, Remembrance, Thanksgiving, Christmas. The admin's Wall controls have an **Occasion** picker that stores `events.theme_slug` and suggests the title ("Christmas Wall") and question. `EditionSummary.themeSlug` is carried in Supabase and simulation. The nav shows "✶ Christmas Wall · N sentences" on an occasion.
- **History** (`/history`, in the nav): every sealed Wall, newest first, as stones with occasion chips (`?occasion=christmas`), each with its Victor's sentence; it links to `/archive/N`.
- **Rising** (README formula, `src/lib/ranking.ts`, `/api/messages?sort=rising`) now drives the home wall by default. A Rising / Most 🔥 / New stone switch reloads in that order and re-centres. `layoutCentredWall({ rankBy: "order" })` puts the order's first sentence on the centre stone; Most 🔥 keeps ranking by acclaim.
- **Rampart stone**: bigger background blocks with pitched bulging faces; face textures carry mason's chisel tooling; each SVG stone has a broad boss bulge plus a crisp worn arris (relief filter: boss blur 16 + arris blur 3, surfaceScale 7).

## 2026-12-03 (latest): stone modal, 👎 weathering, ancient stone, About/Engrave as walls

- **Stone modal** (`src/components/stone-modal.tsx`): clicking a stone on the home wall no longer navigates. The stone rises from its place and grows to the middle (FLIP transform). 👍 "Keep it" (= 🔥, `/api/react`) and 👎 "Wear it down" fade in after it arrives (keyframe animation, not a transition) and fade out before it sinks back. It shows the number, 🔥, rank today ("11th of 18 today") and 5 fame marks. Famous words and Victors open read-only. A new visitor's first vote may ask for the bot check, as 🔥 always did. `WallSvg` gained `onOpen`; other walls (Monument) still link.
- **👎 backend**: migration `20261203160000_message_downs.sql` adds `messages.down_count`, private `message_downs` (one per visitor per sentence) and RPC `add_down_reaction` (live Walls only). `public_messages.down_count` is public. `/api/react` takes `kind: "fire" | "down"`. Simulation mirrors it. **👎 never chooses the Victor**; it shows as weathering: +1 crack per doubling, at most `MAX_DOWN_CRACKS` = 4. `db:verify` is now 140. Applied to Supabase dev.
- **Performance**: the home wall re-rendered every second (clock), and infinite "breathe" filter animations made the whole SVG repaint every frame (3.5 fps headless). `WallSvg` is now `memo` with stable props, and the breathing animations are removed (the glow stays): 51 fps.
- **Stone**: ancient weathered faces (erosion, dissolution pits, soft honeycomb, rain streaks, grime, lichen), raised bosses and recessed hollows, grit; edge grime in the bevel filter; textures are now seamless (`make_tileable`). Daylight ink 6.7:1 typical, 4.4:1 on the darkest 2%.
- **Famous stones**: up to 10 two-course "tall" stones (`TALL_SIZE`, about 12% of real sentences); the famous ones get warm amber stone (`--sunburn`) and gradient gold letters (yellow-white-yellow) with a halo, moonlight white-blue by night.
- **Lettering styles** for famous words: classic, italic, script (Caveat), carved (Marcellus), modern; the layout uses `STYLE_WIDTH`. 111 famous sentences.
- **Pages**: `/about` and new `/engrave` are walls of HTML stone blocks (`.stone-course`, `.stone-block`, `.is-feature`); the nav's Engrave goes to `/engrave`. `loading.tsx` shows empty stones with a light sweep. The page veil is a dark warm tone (`--veil-rgb`), so the background wall shows.
- **Theme by clock**: Daylight 06–18, Moonlight 18–06; a manual pick lasts until the next switch (cookie).

## 2026-12-03 (later): the home page is the wall

User direction, applied in commits `e96abcb` to `32b4e94` on `dev`:

- **Home = one draggable, zoomable wall** (`src/components/home-wall.tsx`, `src/lib/wall/viewport.ts`). Drag to pan, wheel/pinch to zoom (0.5 to 2x, never below "covers the screen": no empty edges), arrows/+/-/0, and ⌂ glides back to the start. More sentences load near any edge; a re-layout keeps the stone under the centre of the screen in place.
- **Layout** `layoutCentredWall` (`src/lib/wall/engraved-layout.ts`): the most answered sentence is a feature stone spanning 3 courses (2 on phones, capped to the screen) at the exact centre. Courses beside it are filled first, then courses alternate above and below; within a course, fame places stones nearest the centre. Famous words fill gaps (no empty stones inside). The frame is uncarved: a blank stone ends every course and blank courses run above and below. "Your sentence here." takes the left edge of the middle course (`edgeSentence`). The wall is sized from the screen (`minWidth`/`minCourses`) and re-laid wider when too tall, so it grows in every direction. On a quiet day (fewer than ~60) famous words join as real, lowest-ranked stones.
- **First view**: zoom 0.6 desktop / 0.62 phone, centred on the feature stone; about 28 sentences fully readable on 1440x900.
- **Search and map** are folded stone buttons (top-left / top-right). Search matches text and author, also queries `/api/messages?q=`; results offer "On the map" (pin on the minimap, outline in fire) and "Navigate" (glide and zoom).
- **Nav**: THE WALL · Engrave (opens the publish dialog anywhere) | "Engrave your words in history — HH:MM:SS" over "**N** sentences" | About · theme. One shared `/api/event` poll (`src/components/nav-clock.tsx`). The simulation bar is gone from the header; Today/Watch/etc. are in the footer; FAQ and feedback moved to /about; no footer under the home wall.
- **Theme**: one stone toggles sun/moon. Automatic (device) until picked; the pick is a cookie `thewall-theme` that the server reads in `layout.tsx` (no flash). The "System" option is gone.
- **Look**: darker stone in both themes, rechecked for contrast against the darkest 2% of the stone face. Daylight ink is `#2a1a05` (5.2:1); gold letters are deep gold-brown `#3f2600` with the gold in a halo. Gold is daylight-only; Moonlight uses moon-silver. Moonlight is much darker with 13:1 engraving. Cracks are fine, tapering, branching hairlines.
- **Remote**: origin is now `https://github.com/sacredAST/the-wall.git` (the old one is kept as `devexpert`). `dev` and `main` were pushed; GitHub's default branch is `dev`. **Rule from the user: ask before pushing a big new version.**

Open, by the user's request: clicking a stone should open a fading modal (zoomed stone, 👍/👎, fame) instead of navigating; 👎 will show as more cracks (capped so the text stays readable), and 👍 maps to 🔥. View counts (for "seen") are not recorded yet.

## 2026-12-03: Sunstone redesign, signed sentences, famous words (branch `dev`)

The user restated the purpose: anyone leaves a sentence for $1; the one with the most votes wins and is recorded forever, shown on the home page. Asked for a new design: ancient but not classic, respectable and friendly. Built in steps, one commit each (`cf72cdd` … `5d70468`):

1. **Palette and type.** Five dark themes became **Daylight** (sunlit sandstone, umber ink, terracotta $1/🔥, ochre gold Victors) and **Moonlight** (blue-grey stone, silver ink, pale moon gold, 🔥 still warm). All text tokens pass WCAG AA on every surface (checked numerically). Fraunces (display) and Figtree (body) replace Cinzel, Instrument Serif and Geist. Pill buttons, soft corners.
2. **Hero = the newest Victor**, carved large on a tablet with a laurel (`latestVictor`), then "Today's Wall": clock, **Leading today** (by the Victor rule via `loadVictorRace`, not the Rising pick), totals, $1. The intro film and the faint painted stone are gone.
3. **Theme follows the device** (`prefers-color-scheme`, live) via a boot script before first paint; the switch offers System / Daylight / Moonlight; System forgets a stored choice. **Background**: a generated ancient wall (`scripts/generate-wall.py`, seeded) lit by sun or moon, under a veil, with a sun glow or a shaded moon and stars.
4. **`EngravedWall` (SVG)**: one sentence per stone, engraved (lit lip / shadowed cut), each stone links to its sentence. Layout engine `src/lib/wall/engraved-layout.ts` is pure and seeded.
5. **The Monument** became an engraved wall of Victors (chronological, newest gilded). `monument-canvas.tsx` and `hero-intro-film.tsx` were deleted; the plot geometry in `lib/monument/canvas.ts` stays for the DB/API.
6. **Vivid stone**: background regenerated with realistic relief (domes, chisel, pits, cracks, weathering, AO); joint-free `stone-face-{sun,moon}.webp` fill each SVG stone; a bevel filter wears edges. **Hover** pours sunlight/moonlight onto the stone under the pointer (clipped), keyboard focus too.
7. **Rectangular ashlar** background (the user preferred rectangles to polygonal masonry). **Acclaim** (🔥×3 + views, log, relative to the wall) sets letter weight and light.
8. **Blueprint** (from the user's sketch): wavering shared course joints, bowed verticals, sentence centred and bold, author bottom-right, number and 🔥 bottom-left. **Stones fit their sentences** (1–3 lines + footer); courses close with ≤12% stretch (60% on phones) or a blank stone. **Fame steps**: 5 font sizes (0.88×–1.5×) by acclaim; the single most-answered sentence is **crowned**: gold sunlight (Daylight) / white-blue moonlight (Moonlight). **56 famous sentences** (`src/lib/content/famous-sentences.ts`, attributions checked, misattributions excluded) on the home page (18/day, deterministic) and `/words`, labelled "From history": no number, 🔥 or link.
9. **Signed sentences** (see the decision below).

Gotchas: one `next dev` per folder; a dev server started by an ended session dies with EPIPE / "Jest worker" errors, so restart it; `.monument-page` already existed in CSS (the new page uses `.victors-page`); `className` on `MonumentTitle` replaces `monument-title`, so pass both.

**Decision (by the user): sentences may be signed.** This changes the README's "anonymous monument". The name is optional (blank = anonymous), ≤40 characters, moderated like the sentence, with no links, emails, handles or phone numbers. It is set at checkout and frozen (`freeze_payment_intent_terms`), then copied onto the message by a BEFORE INSERT trigger (`messages_copy_author_name`); `publish_paid_message` is untouched. `public_messages.author_name` is null once removed. Names are **not** in the sealed archive v1, so fingerprints are unchanged. Migration `20261203150000_author_names.sql` is applied to Supabase dev; `db:verify` 133.

**Decision (by the user): famous sentences shown by default.** Consistent with "never seed fake messages": they live in static content, never in `messages`, and are always labelled as history.

**Git (user's instruction):** work on `dev`, commit and push each step, merge to `main` only after the user tests. Author `sacredAST`. The `Co-authored-by: Cursor` trailer was stripped from all history with `filter-branch` (contents, authors and dates verified identical; backup bundle in the scratchpad). The force-push and every push since are refused: ENV-004.

## 2026-12-03: browser journey test; purpose-critical P2 fixes (016, 019, 022, 024, 030, 031)

The user asked to test everything except the wallet, and to bring the project in line with its purpose (README / overview).

- **e2e**: `e2e/journey.spec.ts` covers the whole promise in a real browser (simulation only; it skips itself elsewhere). Start → practice publish and keep the Wall Key → a second visitor's 🔥 (an author has no 🔥 on their own mark, by design) → CLOSE → FINISH → `/verify` "Verified archive" → the download's sha256 equals the fingerprint → Wall Key claim → openNext → the sealed Wall still verifies and claims by `?edition=`. 5/5 pass in simulation; 4 pass + 1 skipped against Supabase.
- **Playwright bug fixed**: the base URL was `127.0.0.1`. Next 16 dev blocks client chunks for that origin ("Blocked cross-origin request"), so pages never hydrated and every click was a no-op. Now `localhost`.
- Gotchas for the next session: only **one `next dev` per project dir** (the second exits). A dev server started by an ended session dies with `EPIPE`/"Jest worker" errors, so restart it. `/api/admin/event` is **PATCH**. Locator `isEnabled()` waits for the element; check `count()` first.
- Not tested against Supabase: a full lifecycle (it would permanently seal an empty Wall №001, and sealed archives are write-once by design).
- **ISSUE-016** (anonymity): the `reaction_signals.subject` guard now refuses IPv4/IPv6. The old `'\.'` matched "backslash + any char".
- **ISSUE-030** (the Wall Key stays secret): the `/certificate/[token]` page and image routes are deleted.
- **ISSUE-031** (Walls are independent): the per-message claim lockout is scoped to the Wall.
- **ISSUE-022** (no selling from a broken launch): checkout enforces the production contract.
- **ISSUE-024** (public voice): custom title on the hero, no public "Edition", tokens only.
- **ISSUE-019** (hashed-IP keys don't pile up forever): pruning in passing, no cron.
- Both new migrations are applied to Supabase dev (the first push hit a transient `DbConnectError`; a retry worked).
- Checks: 610 tests, `db:verify` 127/127, typecheck clean after `npx next typegen` (stale `.next/types` for the deleted route), lint unchanged (ISSUE-028).

## 2026-12-03: ISSUE-012 fixed (freeze the archive at seal)

**Decision (by the user): freeze at seal.** Rejected: archive schema v2 (hash `text_hash` per message), which would change every archive's format; and keeping v1 with a "redacted after seal" label, which leaves the sealed bytes unrecoverable.

- New migration `20261203120000_sealed_archives.sql`: `sealed_archives(event_id pk, archive_hash, merkle_root, canonical_json text, sealed_at)`. RLS is on with no policies, there are no grants to anon or authenticated, and only service_role may select or insert. A `before update or delete` trigger raises `sealed_archive_immutable`. The JSON is stored as `text` (not jsonb) so the bytes are exact.
- `src/lib/archive/frozen.ts` (pure): `freezeArchive`, `readFrozenArchive` (re-hashes and refuses tampered bytes), `removedAfterSeal`, `redactAfterSeal`.
- `src/lib/archive/frozen-store.ts` (server-only): load and store. On a unique conflict the existing row wins.
- `sealFinalizedEdition` stores the bytes before it records the fingerprint. A retry reuses the stored bytes and never rebuilds from the ledger.
- `loadPublicArchive` (in `src/lib/data/editions.ts`) returns `{ sealed, frozenText, redactedAfterSeal }`. `loadCanonicalArchive` wraps it. Walls sealed before this change are rebuilt from the ledger and frozen lazily when the rebuild still matches the recorded fingerprint.
- Download: serves `frozenText` byte for byte. If sentences were removed after the seal, their text is withheld (`text: ""`, `isRemoved: true`, top-level `redactedAfterSeal`) and the header `X-Archive-Redacted-After-Seal` is set. **Removed text is never republished**; that copy does not hash to the fingerprint, and `/verify` says so.
- `/verify` (`ArchiveVerifyView`): "The sealed copy matches this fingerprint", plus a notice naming the numbers removed after the seal.
- Simulation: `SimulatedArchive.frozen` is set in `sealSimulatedArchive`. `moderateSimulatedMessage` still patches `messages` (the live ledger) but never touches `frozen`.
- Tests: `src/lib/archive/frozen.test.tsx` (helpers, a simulation end-to-end of seal → download hash → removal → redacted download, and the view), `src/lib/archive/seal-frozen.test.ts` (retry reuses the frozen bytes). `db:verify` gained 5 checks (118 total).
- **Applied to the Supabase dev project** (`db push`). Checked there: anon and authenticated are denied, and the trigger is present.

## 2026-12-03: local dev runs on the real Supabase project

- Project `euqxrfjgpjrcgvenvkzx` (us-west-2). Anonymous sign-ins are on. Admin Auth user `admin@thewall.local` is in `ADMIN_EMAILS`.
- **All 24 migrations were applied** with `npx supabase db push --db-url "$SUPABASE_DB_URL" --yes` (CLI 3.5.0). This includes the two new ones (`20261202120000_monument_grows`, `20261202130000_monument_entries_private`). A dry-run now says the database is up to date. `SUPABASE_DB_URL` (session pooler) lives only in `.env.local`.
- First Wall inserted: slug `the-wall`, Wall 1, `network: base-sepolia`, opens 2026-12-03 07:30Z, closes 2026-12-04 07:30Z (the DEPLOYMENT.md step 7 shape).
- SQL tests run against the live DB: `monument.sql`, `numbering.sql`, all `rls.sql` checks as anon (every private table and RPC is refused), plus the ISSUE-004 anon-denied check all pass. `verify.sql` passes its structural checks. Its last block only fits the dev `seed.sql` (fixed seed event id), so it fails on a real project by design.
- `.env.local` now has `NEXT_PUBLIC_SIMULATE_LIVE=false`. The dev server serves every public page and API with 200 from Supabase. Signed out, `/admin` redirects to login and `/api/admin/stats` gives 401. A wrong password gives 401. `POST /api/session` creates an anonymous user.
- To run SQL against the project without psql: a throwaway `pg` client in the scratchpad (not a project dependency).
- The user confirmed the browser login to `/admin` works on Supabase (2026-12-03).
- Not yet: a publish. Publishing needs a Base Sepolia wallet and a real `NEXT_PUBLIC_TREASURY_ADDRESS`/`BASE_TREASURY_ADDRESS` (still the zero address).

## 2026-12-03: Supabase project connected (partly)

- The user created Supabase project `euqxrfjgpjrcgvenvkzx`. Its URL and publishable key are in `.env.local` (git-ignored). Supabase's new `sb_publishable_` key goes in `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `sb_secret_` goes in `SUPABASE_SERVICE_ROLE_KEY`. supabase-js 2.112 accepts both.
- `looksLikeSecret` now also catches `sb_secret_` (commit `3686732`).
- Still needed: the secret key, the 24 migrations applied, the admin user, and `NEXT_PUBLIC_SIMULATE_LIVE=false`.

## 2026-12-03: committed; build and local smoke test pass

Branch `wiki-and-p0-fixes`.

- Commits `c4c8149` (wiki) and `2a6c707` (P0/P1 fixes). The earlier entries that say "not committed" are now committed in these two.
- **ENV-003 workaround**: Git cannot write `.git/index` while Cursor is open, even outside the sandbox. Staging into a temporary index elsewhere works: `GIT_INDEX_FILE=<path outside repo> git read-tree HEAD && git add ... && git commit`, then copy that file over `.git/index`.
- `npm run build` passes. The dev server (local simulation, `.env.local` copied from `.env.example`) returns 200 on `/`, `/wall`, `/watch`, `/monument`, `/archive`, `/claim`, `/how-it-works`, `/admin/login`, `/api/event` and `/api/messages?mix=1`; `GET /api/certificate` returns 405.
- On this machine `curl` to localhost needs `--noproxy '*'` (a system proxy intercepts it).
- npm's registry is set to plain `http://registry.npmjs.org/`. Not changed; the user should switch it to https.
- Next: the user is setting up Supabase.

## 2026-12-02: P1 issues 004–014 fixed (012 in part)

Branch `wiki-and-p0-fixes`. **Not committed**: still blocked by ENV-003.

- **004**: migration `20261202130000_monument_entries_private.sql` makes the raw `monument_entries` private; public reads use the redacting view. `db:verify` asserts anon is denied.
- **005**: `/api/messages` parses `mix`, so the spectator weave on `/wall` and `/watch` runs and its load-more cursor works.
- **006**: `POST /api/claim` takes an optional `edition` and verifies against that sealed Wall. `/claim/[number]?edition=N` exists; `ClaimForm`, the `/claim` winner link and `OwnedMark` pass the edition. Simulation stores Wall Key hashes on each sealed edition (`SimulatedArchive.claims`).
- **007**: Close for review needs CLOSE typed (new `close` action in `src/lib/admin/confirm.ts`).
- **008**: Start/openNext write the theme fields (`themePatchFromInput`), and a changed future Opens time schedules the Wall.
- **009**: `/api/analytics` has an IP rate limit.
- **010**: `/api/report` works in simulation; reports show in the admin console and can be dismissed.
- **011**: the verify route persists `expired` when `publish_paid_message` raises `intent_expired`.
- **012 (part)**: seal fingerprints are write-once.
- **013**: `adminFetch` wraps every admin fetch.
- **014**: `/api/certificate` is POST-only.
- New P2 items found: ISSUE-030 (legacy key-in-path page) and ISSUE-031 (claim lockout shared across Walls).
- Result: 597 tests pass, `db:verify` passes 113/113, typecheck is clean, and lint is unchanged (ISSUE-028).

**Open decision (ISSUE-012 drift).** A removal after seal changes the recomputed archive, so `/verify` shows a mismatch. Options:
1. Freeze the canonical archive at seal time (store the JSON) and serve that; show takedowns as a separate notice.
2. Hash each message's `text_hash` instead of its text (archive schema v2), so a takedown doesn't change the hash.
3. Keep v1, and have `/verify` say "redacted after seal" instead of a plain mismatch.

## 2026-12-02: ISSUE-002 fixed (the Monument grows)

**Decision (by the user): grow the canvas.** Rejected alternatives: sealing without carving once full, and keeping a cap that the operator raises by hand.

- New migration `supabase/migrations/20261202120000_monument_grows.sql`. `finalize_event_rankings` only refuses when an explicit `monument_state.capacity` is set. `monument_plot` adds `band * canvas_height`, with band = (p-1)/(cols*rows), so plots 1–25 are byte-identical to before.
- `src/lib/monument/canvas.ts`: geometry gains `perScreen`; `capacity` is now `number | null` (null = no cap); new helpers `screenForPosition`, `screenForY`, `screensFor`.
- `src/components/monument-canvas.tsx`: `/monument` stacks screens, each one viewport tall, and scrolls (`.is-tall` in `globals.css`). The decorative hero shows only the newest screen.
- Tests: canvas growth tests (the first screen is pinned to the old formula), multi-screen component tests, and `db:verify` checks that SQL and TS plots agree at 1, 25, 26, 51 and 100.
- Result: 573 tests pass, `db:verify` passes 117/117, typecheck is clean.
- Not yet done: a browser check of `/monument` scrolling with more than 25 entries.

## 2026-12-02: test baseline green, ISSUE-001 and ISSUE-003 fixed

Branch `wiki-and-p0-fixes`.

- **ENV-001**: `vitest.setup.ts` installs an in-memory `localStorage`/`sessionStorage` when Node's experimental global is unusable. The 10 failures are gone.
- **ISSUE-001**: `resolveOpenEventSlug` was replaced by `resolveCurrentEventSlug` (`src/lib/data/event.ts`), which returns the newest `edition_number` regardless of phase. This is safe because `openNext` refuses until the current Wall is sealed, so editions are strictly sequential. It also fixes the site showing edition 1 after edition 2 was sealed.
- **ISSUE-003**: admin Finish and the lazy finalize in `getEventBySlug` now check the `finalize_event_rankings` error through `finalizeRpcError`. `monument_capacity_reached` gives 409 with a clear operator message, `event_still_live` gives 409, anything else gives 503 "Nothing was sealed".
- New test `src/lib/data/event-current.test.ts`: the first Supabase-mode tests with a mocked service client.
- Result: 568 tests pass, typecheck is clean, lint still has the pre-existing ISSUE-028.
- **Not committed yet**: blocked by ENV-003 (git index write failure).

## 2026-12-02: wiki created

- Full read of the repo at `f14a93d` (database, server, front end).
- Created `wiki/` with overview, architecture pages, issues (29 issues + 2 env issues), status and this log.
- Installed deps (`npm ci`) and recorded the test, typecheck and lint baseline in [status.md](status.md).
- No product code changed.

## Decisions (standing)

These come from README and DEPLOYMENT. Do not change them without a deliberate decision:

- No Vercel Cron to close a Wall. Closing is by clock in SQL and API; finalizing is triggered by an admin.
- No Redis, WebSocket server or disk state. Readers poll `wall_pulse`; Supabase Realtime is not subscribed.
- Never put fabricated counts in creatives. Never seed fake messages or invented past editions. (Famous sentences are static, labelled "From history", never stored as messages.)
- Sentences may be signed (optional, since 2026-12-03); anonymity stays the default.
- The theme follows the visitor's local clock: Daylight 06:00–18:00, Moonlight 18:00–06:00, switching live at those hours. The theme stone overrides it until the next sunrise or sunset (cookie `thewall-theme`, max-age to that moment).
- The home page is the wall itself (drag, zoom, search); the most answered sentence is at its centre.
- Ask the user before pushing a big new version (origin = sacredAST/the-wall).
- Branches: work on `dev`; `main` only after the user has tested.
- Public copy uses `src/lib/brand.ts` vocabulary: "Wall", "Wall Key", "Victor", never "edition" or "token".
- Payment proof is on-chain only. Never trust a client `paymentSuccessful` flag.
