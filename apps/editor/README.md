# Layout editor

A website builder whose page layout comes entirely from the layout synthesizer (`@layout-synth/layout`,
contract in `docs/layout/SPEC.md`). Nobody writes CSS for the page: you add blocks, pick a heuristic, and the
solver decides rows and sizes at every width from 320 to 2560 px.

## Run

```sh
yarn install
yarn editor:dev          # or: yarn workspace editor dev
```

Open http://localhost:3002.

## Deploy

`.github/workflows/pages.yml` builds the editor with `BASE=/layout-synth/` (Vite's `base`; `/` when unset) and
publishes `apps/editor/dist` to GitHub Pages on every push to `main` or `builder/04-design-proof`:
https://jinqili0310.github.io/layout-synth/. To try the same build locally:

```sh
BASE=/layout-synth/ yarn workspace editor build
cd apps/editor && npx vite preview --base /layout-synth/   # http://localhost:4173/layout-synth/
```

## Use

The builder has three panes around the page.

- **Left**: the site's name, its pages (new page with +; the first is Home) and "On this page", one entry per
  block (kind and label). Click an entry to select its block; drag entries to reorder. **All pages** shows a card
  per page (open, rename, keep in or leave out of the menu, delete) and the site's settings: its name, a menu bar
  at the top of every page and a footer at the bottom, each edited once. The menu's links are the pages, ticked in
  a checklist of the current pages, so they follow pages being added, renamed and deleted, and the menu bar has
  five arrangements picked from live previews, each collapsing to a name-and-menu-button form by rule where its
  links don't fit (`docs/editor/site.md`). The site's brand mark is the name's initial on the Look's mark colours,
  or a logo the user uploads (PNG, JPEG, WebP or SVG, kept in the browser), shown in the sidebar, optionally in the
  menu bar, in the footer, and in Preview and Download. The footer has a brand column, the menu's
  links, Help links edited in its Block tab and a © line, plus an optional brand mark, tagline, contact
  lines, social icons (a fixed set of platforms, plain links) and three arrangements picked from live previews;
  cards and prices are padded surfaces of matching width, and a card can show a bundled icon, none by default
  (`docs/editor/surfaces.md`). An optional "Back to top" button shows in Preview and Download (`docs/editor/site.md`).
- **Panel widths**: drag the handle on either side panel's inner edge (or focus it and use the arrow keys,
  Home/End; double-click or Enter resets) to make it narrower or wider. The widths are kept per browser, apart
  from the site, so they never touch undo; the panels share one spacing scale (`docs/editor/sidebars.md`).
- **Canvas** (centre): the page at the chosen width, scaled to fit the workspace times the zoom. Click a
  block to select it; click it again (or double-click) to type. Enter adds a block below, Backspace on an
  empty block deletes it, "/" in an empty block opens the palette. Press anywhere on a block and drag to move
  it. When the move starts, every legal spot is shown faintly: above or below each block, beside each one on
  wide pages (with its split), and into another section, plus each section's column grid. The nearest spot
  lights up, with a snapped ghost and a label. After a short pause the page is shown as it will be after the
  drop. Anywhere else, a label says why not, and letting go sends the block back.
  The selected block has a blue tab: its grip moves the block too; its buttons open the settings, move up or
  down (Alt+↑ / Alt+↓), duplicate and delete. The blue "+" on the left and bottom edges set where the next
  block goes (the blue line); the one on the right adds it *beside* the block. Drag the block's side or a
  bottom corner dot to give it a preferred width in twelfths. Both are hints to the solver (SPEC 2.6), which
  follows them on wide pages when it can and still decides every position. No grid is drawn at rest; it
  appears only while a block is moved or resized (docs/editor/grid.md).
- **Section bar** (above the page): names the section its controls act on: the selected block's or section's
  while it is on screen, otherwise the one at the reading line as you scroll (docs/editor/sections.md). The
  "On this page" outline marks the same section's row as "you are here" (one source for both). Its
  swatches set that section's colour (a section starts at each heading), chosen from the current look's roles: background, soft, accent or inverse, drawn as a band behind it,
  also in Preview and Download. Text, controls and pictures in the section use that colour's own scheme. "Try another
  layout" switches that section to its next solver variant (COST 1.3) that lays it out differently, leaving the
  rest of the page alone; the same section always gives the same sequence, and undo goes back.
- **Gaps** (margins, gutters, row and section gaps): nothing is drawn at rest. Hover a gap to light every gap of
  its role, with its size, its step on the spacing scale and how it relates to the others. Click it to select it
  (Alt+↑ / Alt+↓ step it), or drag it to change it in scale steps, with a preview of the page. Refused steps name
  the rule they would break. The Style tab's ladder shows all four roles, and the Spacing cards read "Custom"
  when the roles differ from Tight, Normal and Roomy (`docs/editor/spacing.md`).
- **First steps** (bottom left): six things to try, ticked as you do them; close it with ×.
- **Right**: *Add* (the palette: click a name to add at the blue line, drag it onto the page, or search and
  press Enter), *Block* (what the block is for; **Turn into…**, which changes any block into any other kind and carries its
  words across, warning on each choice about what would not fit, see `docs/editor/turn-into.md`; where the layout
  put it at the current width; its text, picture address or file, crop, width limits, layout wishes and
  actions; for the website blocks their fields, such as a chart's bars and numbers, each section with a
  one-line explanation), and *Style* (the **Look** cards, one per colour pack, which recolour the page, its
  pictures and the download live and never move a box (`docs/editor/themes.md`); the type scale: golden ratio
  or a modular scale, with what each feels like and its sizes drawn at their real size; **Composition**: Calm,
  Lively or Daring, which decide on wide pages which rows may be centred and whether pictures run to the page
  edge and are cut on a slant, SPEC 2.8, `docs/editor/composition.md`). An image's Block tab can turn "Run to
  the page edge" and "Slanted edge" on or off for that picture. It can also give a picture a **caption**: words
  under the picture, inside its box, in the page's small text (Caption switch and field, or **Add caption** on a
  selected picture, then type on the page; `docs/editor/captions.md`). The last card, **Your
  colour**, derives a whole pack from one picked colour, nudged for readability when needed (`docs/editor/themes.md`,
  "Your colour"). The page and every block use only the chosen pack's roles, and there is no per-element colour. Input outside the SPEC limits is
  refused with a message and the block is left out of the layout until fixed.
- **Toolbar**: phone, tablet and desktop widths; the width ruler, whose ticks are where the layout changes
  (tall: a new frame tier, short: a row instance starts, from the layout/2 output); the width in px; zoom;
  fit width to the window; undo and redo (also Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z); hide the right panel;
  **Preview** (the site as a visitor sees it, in a working frame: the menu, footer, buttons and product cards open
  the other pages, with Back and Forward; product options can be picked; Add to bag fills a local bag with a
  drawer, and Check out and a sent form go to Thank you, with nothing leaving the browser; device presets Fit
  window, Phone, Large phone, Tablet, Laptop and Desktop, with Rotate for phones and tablets and the zoom shown;
  Escape or Exit returns to the page you started on; `docs/editor/preview.md`); **Download** (one self-contained
  HTML file with the layout/2 JSON, the blocks, the font, the pictures and a small script that places the boxes at
  the window's width, so the file reflows like the canvas without the solver; its buttons, options, fields and bag
  work as in Preview, and its page links point to the sibling pages' file names).
- **Blocks**: text, title, heading, small heading and image, plus the composite blocks of SPEC 2.5: hero (a big
  title in the display font, a sentence and up to three buttons, each with its own label and link: a page, a
  section, Add to cart, email, phone or an https address, Automatic by default; `docs/editor/buttons.md`), bulleted and numbered list, quote, question and answer, divider, chart, menu bar, card, big number, price,
  buttons, moving banner, footer, rating question, step-by-step form and form. A composite is drawn from the
  solver's own part layout (`compositeMarks.ts`), the same on the canvas and in a download; click it to select
  it and fill it in on the Block tab. The moving banner stands still when the system asks for reduced motion.
  Each kind has a default width until you resize it: dividers, banners and headings run full width, pictures,
  charts, forms and buttons wide, prose at the reading measure, and cards, prices and big numbers in thirds and
  quarters (`docs/editor/block-widths.md`, SPEC 3.7).
- **Placeholder pictures**: seeded, procedural SVG scenes (landscape, sun and hills, geometric, waves, blobs,
  product on a plinth, portrait), drawn in the colours of the picture's own section in the current pack, at the
  block's aspect. The Add tab's "Placeholder picture" has Shuffle for another seed; an image's Block tab can
  change its shape and shuffle it. The same seed always gives the same picture, with no network. The starter
  site also uses subject scenes (a cup, beans, coffee bags, a shopfront), which Shuffle keeps and only reseeds.
- **First visit**: a browser with nothing saved opens a starter shop, Fernwood Coffee, a small roaster with Home,
  Shop, a product page, Gifts, Coffee club, Brewing guide, About, Contact, FAQ, Shipping & returns and Thank you,
  built from the local product data in `docs/editor/starter.json` (`docs/editor/starter.md`). The pages the tests
  use are fixtures only and never shown (`docs/editor/test-pages.md`); a browser that got them earlier loses the
  unedited ones once, as one undo step. Outside developer mode an engine sample or test page the user edited goes
  too, once, with a notice that offers Undo (R52). `?sample=engine` opens the engine explainer page instead.
- **More** (top right): the device presets from `docs/layout/data/devices.json` and Delete page.
- **Developer mode** (R52): the engine and test tools are not for merchants, so they show only after `?dev=1` was
  opened in this browser, which keeps it until `?dev=0` or the menu's "Leave developer mode". The menu is then
  **Tools** and adds the sample page, a website sample with the composite blocks, random pages of 30, 200 or 1,000
  blocks (the session 4 fuzz generator; the largest leaves room for the site's top and footer), box outlines and
  **Verify** (runs the independent verifier, `@layout-synth/layout-verify`, on the current layout at every width).
  `?sample=engine` is the other developer entry. The e2e helper `tools()` in `e2e/editor-server.cjs` turns
  developer mode on before it opens the menu.

Pages are kept in this browser's localStorage ("Saved in this browser" in the top bar); pictures from local
files are scaled down and kept in IndexedDB (the page stores `local:<id>`).

The solver runs in a Web Worker: a page is solved once when loaded (about 1 s for 1,000 blocks), then each
edit uses the incremental API and applies the returned diff (tens of milliseconds); a change to any other page
input (heuristic, variant, density, spacing or the Look's fonts) loads the page again. Text is drawn as the
model's own lines (`breakLines`, SPEC 4.4) in the Look's bundled fonts (SPEC 2.7; Inter in Classic).

## Test

```sh
yarn workspace editor test        # unit tests (vitest)
yarn workspace editor typecheck
yarn editor:e2e                   # Playwright: smoke, view controls, pictures and limits, text parity, builder
node e2e/builder-01.cjs           # builder shell: ruler ticks, Download, +, tab, palette, outline, Preview
node e2e/builder-02.cjs           # composite blocks: every palette kind, chart numbers, text fit, Download
node e2e/builder-03.cjs           # beside and resize hints, Try another layout, section colours, First steps
node e2e/builder-04.cjs           # Turn into… for every kind, words carried over, undo, keyboard; Block tab help
node e2e/builder-06-spacing.cjs   # gaps as small blocks: hover relations, scale-step drag, refused steps, ladder, undo
node e2e/theme-check/selftest.cjs # the independent colour check's red and green cases
node e2e/builder-06-theme.cjs     # Look cards, colour check on canvas and Download under every pack, section pictures, fuzz
node e2e/builder-07-composition.cjs # starter beside pairs side by side at 1440 and 820, hero, Composition, bleed and slant, section Try another
node e2e/builder-07-preview.cjs   # Preview as a working site: links, Back, options, bag, checkout, form, Escape; device presets
node e2e/builder-07-menu.cjs      # menu bar links: tick, untick, reorder, relabel, six at most, pages, undo, Preview, reload
node e2e/builder-07-navbar.cjs    # menu checklist of the pages, menu bar arrangements at 320-2560, undo, reload, compact menu in Preview
node e2e/builder-07-logo.cjs      # site logo: initial on theme colours, menu bar mark, upload checks, every arrangement, undo, reload, Preview, Download
node e2e/builder-07-buttons.cjs   # button labels and links: Block tab, canvas label, each link kind, broken links, undo, Preview, Download
node e2e/builder-07-dev-tools.cjs  # merchant menu without engine and test tools; ?dev=1 shows them, kept, ?dev=0 and Leave turn it off
node e2e/builder-07-leftovers.cjs  # an edited Sample page leaves the sidebar and menu bar with a notice; Undo restores it; ?dev=1 keeps it
node e2e/design-proof.cjs         # annotated proof shots, relationships, 320-2560 sweep and insert/delete recordings
node e2e/editor-view.cjs          # heuristics, device presets, fit window, random pages, Verify
node e2e/editor-images.cjs        # local pictures in IndexedDB across reloads, refused input
BROWSERS=chromium,webkit,firefox node e2e/editor-text-parity.cjs
node e2e/editor-screenshots.cjs   # refreshes docs/layout/screenshots/
```

The e2e scripts reuse a server on port 3002 (or `EDITOR_URL`) and otherwise start one. The parity check
recomputes the SPEC 4.3 lines from `docs/layout/data/font-metrics.json` itself, in the font the browser drew
each box in, and, for every text box on five random pages in Classic and one more in each other Look (`LOOKS`,
`LOOK_PAGES`) at 13 widths, asserts that the drawn lines equal the model's and that each line's real width fits
its box. Results are in SPEC 4.4.

The smoke, view and pictures checks save screenshots of their key steps to
`docs/layout/e2e-screenshots/05/`, the builder checks to `docs/layout/e2e-screenshots/builder-01/` and `builder-02/`.
