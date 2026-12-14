# Wall and stone design guide

THE WALL opens for each event, usually for one week, and anyone can engrave a sentence for $1. History groups the sealed Walls by event. Their Victors, the sentences with the most 🔥, are carved into the permanent Monument. Every sentence has a place in the masonry. [Product overview](overview.md)

## Visual target

![Weathered rectangular stone courses with dark recessed joints, grazing warm light and inscriptions in several scripts](images/wall-stone-reference.png)

Use the supplied image as the reference for material quality. From a distance, the irregular courses and recessed joints make one continuous wall. At arm's length, each block has its own planes, cracks and worn edges. Close up, the letters look cut into the same rock, with light catching the edges of the grooves. Use the reference's oblique angle for an editorial image or close-up. Keep the interactive wall mostly straight-on so people can locate, read and select stones.

**Start with real stone detail.** The original procedural faces read as flat and game-like. The repository now has four photographic scans. Judge the unlettered faces with display effects turned off before refining them. A finished block should look like quarried and weathered rock. [Stone scan credits](../public/stone-faces/CREDITS.md)

## Source and build the stone

1. **Use believable material.** Build on the photographic rock scans. For additional faces, use licensed close-up photography or photoreal originals with mineral variation, broad fractures, granular pits and occasional tool marks. Include a relatively calm face for reading and forms. Use joint-free, text-free art and record asset sources or generation details.
2. **Preserve relief at three scales.** At wall scale, use staggered rectangular courses, a natural mix of widths and occasional taller blocks. At block scale, use uneven face planes, a softened rim, chipped corners and localized contact shadows where blocks meet. At close range, show fine pores, layered grain and occasional hairline cracks. Concentrate grime and sparse lichen in a few sheltered joints. Keep the center of most faces quieter for the words.
3. **Make seams behave like masonry.** Fit blocks close together with narrow, variable joints. Recess the mortar behind the faces and give it a rough, muted finish. Let a protruding block cast a slightly longer shadow along its lower or side edge. Follow the actual uneven edge instead of tracing each block with an even outline. Vary neighboring textures, wear and depth without turning the wall into a patterned grid.
4. **Change only the texture's color with the theme.** Use the same scan, light direction, relief, contour, crop, tiling scale and wear in Daylight and Moonlight. Daylight uses warm brown-grey sandstone and Moonlight uses cool charcoal with visible midtones. Render the upper-left grazing light once and derive Moonlight from the Daylight pixels with a color grade. A chip, vein or pore must occupy the same position in both themes. [Stone-face build script](../scripts/build-stone-faces.py)
5. **Keep the material stable.** Assign the face variant and crop using a stable stone identity. Keep recognizable details in place through pan, zoom, loading and opening a stone. Carry the selected stone's material into its detail view. Use a closer, higher-detail crop where needed, with the same color and identifying marks.

Keep the reference image as an art-direction sample. Production textures should have their own distinct faces and should hold up as a whole wall on a desktop and as a close-up stone on a phone. Compare both views directly with the reference before spreading the treatment through the app. [Theme tokens](../src/lib/design/tokens.ts)

## SVG stone shapes

The [SVG stone catalog](../public/stone-faces/stone-shapes.svg) contains eight reusable silhouettes. It shows each shape with the same photographic crop in Daylight and Moonlight. Open `/stone-faces/stone-shapes.svg` directly on the app's local server to view the textured sheet.

| SVG symbol | Suggested use |
| --- | --- |
| `short-block`, `square-block` | Short inscriptions and small gaps in courses |
| `course-block`, `wide-block` | Ordinary and longer inscriptions |
| `lintel` | Shallow horizontal blocks and architectural framing |
| `tall-block` | A vertical stone or a stone spanning multiple courses |
| `split-block` | Occasional irregular and heavily weathered edges |
| `victor-tablet` | Large featured or Monument inscriptions |

Use the symbols directly for standalone stones. Their paths inherit the fill, so the caller can supply a solid color or a photographic pattern. Preserve the symbol's proportions and size and crop the texture independently. The interactive wall can use the shapes as profiles for edge treatments while deriving the final outlines from its existing shared joints and sentence dimensions. Choose a shape family by available space and inscription length, then vary wear within that family using a stable stone identity. Keep live text, metadata and hit targets independent of the artwork. [Wall layout](../src/lib/wall/engraved-layout.ts)

## Letters, controls and small details

| Detail | Treatment |
| --- | --- |
| Inscription | Use a crisp fill with a dark upper inner edge and a narrow, lit lower lip. This is the cross-section of a recess under the same upper-left light as the block. Increase the relief at close range. At overview zoom, simplify it to a crisp letterform with one subtle edge cue. |
| Featured inscription and Victor | Give the Victor the strongest carving and most deliberate placement. Use gold in Daylight or silver in Moonlight along the letter edges, with a restrained halo on featured inscriptions. Keep the glow tight to the glyphs. Use terracotta and ember accents for the existing 🔥 and engraving actions. |
| Type and metadata | Use the existing inscription serif where its glyphs are supported. Keep body text and controls in a clear sans serif, and use tabular figures for counts and clocks. Center the inscription inside its usable face. Keep the number and 🔥 count toward the lower left and the optional signature toward the lower right, with room for both to wrap or move below on a tight stone. |
| Real text and languages | Keep visitor sentences, signatures and labels as selectable or accessible live text. Use script-appropriate fallbacks and natural bidirectional shaping, with room for accents, marks and tall glyphs. Use the visitor's actual words and the existing “From history” label on curated quotations. Leave filler stones blank. |
| Buttons, icons and focus | Give primary actions a shallow, matte stone or metal face. Use lighter engraved labels or simple line icons for secondary controls. Use a narrow edge highlight for hover, a small inset change for press, and a distinct visible focus outline. Pair chosen, disabled and error states with shape, icon or text cues. |
| Fields, errors and loading | Set copy and inputs against smooth, quiet material. Give fields a subtle recessed edge. Keep progress, errors and recovery actions prominent during checkout. Use stable placeholder geometry and a quiet loading state. |
| Motion | Make the opened stone feel connected to its location, with a short, controlled transition and an anchored return. Use an immediate state change or a brief fade with reduced motion. Keep the material stationary during reading. |

Use matte surfaces, restrained highlights and plain typography for utility text. Watch for plastic-looking bevels, uniform rounded tiles, obvious tiled grain, outlines of equal brightness on every edge, broad halos, and animation that competes with the words. [Engraving filters](../src/components/engrave-filters.tsx) · [Stone modal](../src/components/stone-modal.tsx) · [Font setup](../src/app/layout.tsx)

## Apply the material across the site

| Surface | Implementation direction |
| --- | --- |
| Home wall and stone detail | Establish the complete look here first. Keep the masonry continuous at the initial zoom. The opened stone makes the same face's grain, chipped edge and recessed text visible up close. Make search, minimap and zoom controls compact and clear against the wall. [HomeWall](../src/components/home-wall.tsx) · [WallSvg and EngravedWall](../src/components/engraved-wall.tsx) · [StoneModal](../src/components/stone-modal.tsx) |
| Live Wall, Random and Watch | Carry the face and lettering into sentence cards and spectator views. Keep countdown, discovery and reactions quick to scan. A single inscription can read like a stone on display, with a quieter surrounding surface. [WallLive](../src/components/wall-live.tsx) · [MessageCard](../src/components/message-card.tsx) · [RandomMode](../src/components/random-mode.tsx) · [WatchDeck](../src/components/watch-deck.tsx) |
| Monument, Archive and curated words | Use the same stone family. Give Victors the most considered presentation. Use quieter lighting on sealed Walls and curated quotations so labels, dates, and archive controls remain clear. Apply the treatment to index and detail pages. [MonumentIndex](../src/components/monument-index.tsx) · [MonumentEntryView](../src/components/monument-entry-view.tsx) · [ArchiveBrowser](../src/components/archive-browser.tsx) · [EditionCard](../src/components/edition-card.tsx) · [FamousWall](../src/components/famous-wall.tsx) |
| Navigation, content and actions | Treat the header and footer as restrained architectural framing. Use smoother slabs for reading pages, dialogs and forms. Carry the same typography, accents and small details through publishing, message views, claim and certificates. Keep dense admin screens readable with the typography and state colors of the public app. [SiteShell](../src/components/site-shell.tsx) · [Global CSS](../src/app/globals.css) · [PublishDialog](../src/components/publish-dialog.tsx) · [MessageExhibit](../src/components/message-exhibit.tsx) · [ClaimForm](../src/components/claim-form.tsx) · [CertificateView](../src/components/certificate-view.tsx) |

On the home wall, project a diagonal shaft of light from the upper left, with irregular shadow breaks and softer light spilling past its edges. Match the upper-left direction baked into the stone. Use warm sunlight in Daylight and a quieter silver-blue shaft in Moonlight. A separate narrow fade lets the four sides disappear into warm haze or darkness. The overlays stay fixed to the viewport while the masonry moves and stay visible during keyboard focus. Keep the texture visible in lit and shaded areas and keep search, map and zoom controls above the light. [Home wall light](../src/components/home-wall-light.tsx) · [Home wall styles](../src/app/globals.css)

Keep the header wordmark and theme icon recessed into the stone, with a dark cut and a narrow lit edge. The theme button spans the entire stone. Its hover feedback comes from the rim of that same surface. [Header markup](../src/components/site-shell.tsx) · [Header styles](../src/app/globals.css)

Cut the large page titles into a darker, honed slab. Use the letter outlines and fine grain as the height map so upper-left light catches the edges and individual facets of the recess. The same cut reflects warm gold in Daylight and cool silver in Moonlight. Keep the footer on a quiet course of darker stone with pale, mixed-case links that wrap into rows on a phone. Keep the stone crop and label color steady on hover. Use the lit rim, deeper pressed shadow and visible keyboard outline to show the action state. [Engraving filters](../src/components/engrave-filters.tsx) · [Page and footer styles](../src/app/globals.css)

In the close-up, use one continuous stone face and preserve the selected block's outline and texture crop. Trace the chipped contour with a fine border. Keep the upper-left rim lit and shade the lower-right rim from within. Cast a tight contact shadow and a softer falloff outside the silhouette. The face, borders, and shadows should move together when the stone opens and returns. Allow long content to scroll within the face. [Stone modal](../src/components/stone-modal.tsx) · [Stone styles](../src/app/globals.css)

In the Daylight close-up, show a shaft of sunlight across the stone. Light the recessed gold as part of that surface. Let a few facets catch stronger highlights and scatter a little warm light onto the adjacent rock. Keep the grooves and the shaded parts of the inscription readable at phone sizes. [Stone modal](../src/components/stone-modal.tsx)

Hone the parts of the stone people read for longer, including Archive plaques, Monument exhibits, and About instructions. Keep the same photographic grain in both themes and tint the face warm in Daylight and cool in Moonlight. Use a dark stone surround behind Watch so the countdown, inscriptions and spectator modes stay legible in either theme. On phones, let the Live Wall filters form new rows and keep the Watch rank and reaction count together above the inscription. [Reading and spectator styles](../src/app/globals.css)

When more inscriptions arrive on the home wall, keep the same point on the inscription nearest the middle of the viewport at the same zoom. Move the camera with the masonry before the next paint, and defer batches while someone is panning or pinching. [Home wall](../src/components/home-wall.tsx) · [Viewport math](../src/lib/wall/viewport.ts)

Show the current event name and Wall number in the navbar. Give the central stone to the most answered inscription in Rising and Most 🔥, using votes and views, and follow the selected order in the other modes. In History, each block shows its event, Wall number and Victor and links to the complete sealed Wall. The Monument fills the viewport with one explorable wall of Victors. Each winning stone shows its sentence, signature, event, Wall number and final votes. Opening a stone reveals its sealed record. [History](../src/app/history/page.tsx) · [Monument](../src/components/monument-index.tsx)

Right-click a home-wall inscription or press Shift+F10 with the stone focused to open, center on, or copy it. Use the stone's irregular contour for keyboard focus and clear the focus decoration while dragging. The historical quotations on the home wall and Words share thumbs-up and thumbs-down totals. One vote per visitor counts toward those totals. [Stone menu](../src/components/stone-context-menu.tsx) · [Historical voting](../src/components/historical-votes.tsx)

Set the close-up vote buttons into shallow recesses with etched thumb icons. Keep the labels and counts readable in both themes and on narrow screens. Light the rim on hover and show a recessed border and a small check when the vote is recorded. [Vote controls](../src/components/stone-vote-button.tsx)

Use the themed Perfect Scrollbar thumb on public reading pages and preserve native wheel, touch and keyboard scrolling. Keep anchor links and the sticky header usable as the height of the page changes. [Site shell](../src/components/site-shell.tsx)

## Responsive behavior

| Viewport | Expected behavior |
| --- | --- |
| Phone, 320–479 CSS px | Show fewer courses and larger readable inscriptions at the starting zoom. Keep Engrave and the clock visible on the live Wall. Keep search, map and zoom reachable and prevent tools from covering the lead inscription. Use a single-column detail sheet with a reachable close control and scrolling content. Let metadata wrap. Keep the composer and its action usable with the on-screen keyboard open and respect safe-area insets. |
| Tablet and short landscape | Reflow navigation and controls based on available width and height. Collapse secondary tools when space is tight. Keep the selected stone in view after an orientation change and let dialogs scroll within the available height. |
| Desktop and wide screens | Show more surrounding courses while keeping the main inscription readable. Anchor tools near the edges. Constrain line length in explanatory pages and close-up panels while letting the masonry fill the available space. |

Aim for at least 44 × 44 CSS px for touch controls. Support tapping to open a stone, panning and pinching inside the explorer, and using visible zoom or reset controls with touch and keyboard. Keep normal page scrolling and browser zoom available elsewhere. Preserve focus when opening and closing details. Check at 200% browser zoom, with long text and mixed scripts, and with textures unavailable. Solid fallback surfaces must still make text, focus and controls visible. [Wall viewport behavior](../src/lib/wall/viewport.ts)

## Implementation order and sign-off

1. **Prove the artwork.** Capture one bare block and a small wall section in both themes. Review them at normal wall size and close range. Look for variation between neighboring blocks, identifiable facets, natural chips and a credible joint shadow. Flip the theme on the same stone and verify that the faces, fractures and grain stay registered. If the blocks still resemble flat tiles, rework the artwork or the lighting before adding more effects.
2. **Build the home wall and opened stone.** Apply the approved material to both SVG and HTML using shared theme values. Keep existing layout and interaction logic wherever it supports the brief. Prefer appropriately sized static WebP assets, reusable SVG definitions and effects scoped to visible stones. Higher-detail assets can load when the reader opens a stone. Preserve viewport culling and check a populated wall while it loads, pans and zooms. [Wall layout](../src/lib/wall/engraved-layout.ts) · [Edge masks](../src/app/stone-edges.css)
3. **Carry it through the other surfaces.** Check ordinary, selected, focused, disabled, loading, empty and error states in both themes. Keep the current publishing, voting, Archive and Monument behavior and all existing public routes working through the redesign. Use local simulation to exercise those flows.
4. **Collect visual evidence.** Capture before-and-after views of the home wall, opened stone, engraving dialog and Monument at phone and desktop sizes in both themes. Check at 320, 390, 768, 1024 and 1440 CSS px, including a short landscape viewport. Supplement Chromium checks with Firefox and mobile Safari. Show a short sentence, one at the 140-grapheme limit, a signature, and mixed left-to-right and right-to-left text. Verify 4.5:1 contrast for normal text on its rendered surface, clear keyboard focus, reduced motion and responsive touch behavior. Run the existing smoke and lifecycle checks in simulation. [Browser test configuration](../e2e/playwright.config.ts)

The redesign is ready when the first view reads as one real wall, the close-up holds up as rough stone with cut letters, and people can comfortably browse, read and engrave on a phone.
