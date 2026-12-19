# The site

The editor edits a site, not loose pages: a site has a **name**, an ordered list of **pages** (the first one is
Home), a **top of every page** (a menu bar) and a **bottom of every page** (a footer), both on by default and each
optional. The top and footer are edited once and shown on every page, on the canvas, in Preview and in Download.

## Model

- `apps/editor/src/model/site.ts`: `Site { name, top, footer?, hidden?, tones?, navbar?, logo?, backToTop?, menu? }`. Pages never store the site's
  blocks. `composePage` adds the top (id `site-top`) first and the footer (id `site-footer`) last to the page the
  editor shows; `splitPage` takes them out of an edited page again. A changed brand becomes the site's name, a
  changed footer text the site's footer, and a section colour on either is kept on the site.
- **Undo.** The site is part of the page's history (`useDocuments.ts`, its `Aux` state): every undo step holds the
  page and the site before the edit, so a site edit (the name, the top or footer on or off, the footer text, a
  page left out of the menu, a menu link added, removed, moved, relabelled or pointed at another page) is one undo step, and undo gives back the identical site and so the identical layout.
  Renaming another page from All pages is a step too; it also holds that page's old title. Typing into the name,
  the footer text or a page title is one step per run of typing, like typing into a block. Switching pages starts
  a new history, as before.
- **Menu links (R33).** The menu bar's links, and the footer's links that repeat them, come from one list:
  `menuEntries(site, pages)` in `site.ts`, at most six (the menu bar's limit, SPEC 2.5).
  - Until the user first edits the menu, the list *follows the pages*: the titles of the pages not left out of the
    menu (`hidden`, "In the menu" on each page's card), in page order. A new page joins it. Sites saved before
    R33 therefore load, lay out and export byte for byte as before.
  - The first menu edit (in the Block tab, on the canvas, or "In the menu" on a card) writes the list it showed
    into `site.menu`, an ordered list of `{ page, label? }`, and drops `hidden` (`model/menu.ts`). From then on
    the list is explicit: a new page is not added (its card's "In the menu" still adds it), deleting a page drops
    its link, and renaming a page renames each link to it that has no label of its own.
  - A link's label is the page title, or its own label when the user typed one. A label must fit the menu bar's
    rules (SPEC 2.5: 40 characters, 9 em); one that doesn't is kept as typed with the same warning as elsewhere
    ("A label is too long…", "…too wide…"), and the menu shows the page title until it fits. A title too long for
    a label loses words from its end until it fits.
  - Removing the last link is allowed; the menu bar then shows only the brand.
  - Links point at pages only. Outside URLs are a possible follow-up.
  - **One ordered list, edited in two places (R58; replaced R41's page checklist).** The menu's links, pages and
    web addresses mixed, are one ordered list, edited both beside the menu bar on the canvas
    (`ui/MenuBarEditor.tsx`) and in the Site panel (`ui/MenuLinks.tsx`); the two share their parts
    (`ui/MenuLinkParts.tsx`) and the drag hook (`ui/useDragList.ts`). A page link can only go to a page that
    exists: "Add link" and a row's "Goes to" offer only the pages not in the menu yet, or a web address. While the
    menu still follows the pages, removing a page link or adding one back only toggles `hidden`
    (`dropLink`, `addPageLink` in `model/menu.ts`), so a new page still joins and an old site loads byte for byte;
    a move, a relabel or a web link makes it the site's own list (`site.menu`). At six links both "Add link"
    buttons are disabled ("A menu bar holds at most 6 links: remove one to add another."). Deleting a page removes
    its link; renaming it renames links without a label of their own. Every edit is one undo step.
    - **On the bar.** Selecting the menu bar opens a small "Menu links" editor just below it, right-aligned to the
      bar and clear of its tab and "+" buttons (`.plus-bottom`). Each link is a row: a drag handle, its label
      (click to rename in place: Enter keeps it, Escape drops it, a label that breaks the rules is flagged while
      typing) and ×. "Add link" picks a page, added at once, or a web address with its label. × or Escape closes
      the editor; clicking the bar opens it again. The editor keeps Delete, Backspace, Escape and the arrow keys
      from the canvas's shortcuts.
    - **In the panel.** One compact list (the item rows of `docs/editor/panel.md`): a drag handle, the label and
      where it goes, and ×. A row opens to its label (empty is the page title) and "Goes to": a page, or "A web
      address" with its `https://` address. "Add link" is the same picker as on the bar.
    - **Reordering.** Drag a handle with the pointer: the rows show the drop place while dragging, measured
      against where the rows were when the drag began, and the move lands on release (`moveLinkTo`). With the
      keyboard, ↑ or ↓ on a focused handle moves the link one place, and the focus stays on its handle.
  - **Web links (builder/08).** The menu can also link to a web address outside the site, such as an Instagram
    page (`model/webLinks.ts`). "Add link" → "A web address" takes a label and an
    `https://` address (the button web-link rule, `validUrl` in `model/buttonLinks.ts`) and adds `{ url, label }`
    at the end of `site.menu`, while the menu has room. A web link is a row of the ordered list like a page link,
    with a ↗ mark on the bar's editor; a row's "Goes to" turns a page link into a web link and back
    (`retargetWeb`, `retargetLink`). An empty or invalid label shows the address's site name
    ("Instagram"). An address edited to something invalid is flagged and kept, and the link goes nowhere in
    Preview and a download until it is fixed; a valid one opens in a new tab (`target=_blank`, `rel=noopener`),
    from the menu bar and from the footer's Shop column, which mirrors the menu. Deleting pages never drops a web
    link. The footer's Help column stays pages only. e2e: `e2e/builder-08-menu-links.cjs`.
- **Menu bar arrangement (R41).** `site.navbar` is one of `split` (name left, links right), `centred` (name
  centred, links below), `button` (links left, name centred, the first link as a button at the right), `middle`
  (name left, links centred) or `compact` (name and a menu button that opens the links). Absent means the
  original wrapping row, so an old site stores, lays out and exports byte for byte as before (`model/navbar.ts`;
  stored after `tones`, before `backToTop`). `siteTopBlock` passes it to the menu block as its `arrangement`, a
  `bar(F)` part of the solver (`packages/layout/src/navbar.ts`, SPEC 2.5 "Menu bar arrangements"), mirrored
  independently by the verifier (`packages/layout-verify/src/checks/navbar.ts`). Spacing (an em between items, a
  1.5 em menu button) comes from the rules, colours from the Look's roles. Each arrangement **collapses** by rule
  to the compact form wherever its links don't fit at the width: on the starter (six links) none collapse at
  1440 px, `middle` and `button` collapse at 820 px, and all are compact at 390 and 320 px. Nothing wraps, clips or
  overlaps at any width from 320 to 2560 px. The footer's Shop column keeps repeating the same `menuEntries`
  links, so it always matches the bar.
- **"Try another layout" on the shared sections (R59).** The top and bottom of every page each hold one block, so
  their cost-profile variants were all the same and the picker showed only "Stacked · Current". Their options are
  now the site's arrangements, drawn live like any other section's (`model/siteArrangements.ts`): the menu bar's
  six (`NAVBAR_CHOICES`) for the top and the footer's (`FOOTER_ARRANGEMENTS`) for the bottom, the current one
  first and marked "Current". Picking one sets the same site value as the Block tab's chooser (`site.navbar`, or
  the footer's `arrangement`, through `arrangementsAfter` in `siteAfter`), so the two always agree; it is one
  undo step that gives back the identical layout, and a site that never picks keeps its bytes. e2e:
  `e2e/builder-09-site-layouts.cjs`.
- **Footer (R34, `docs/editor/surfaces.md`).** `SiteFooter { text, help?, linksTitle?, helpTitle?, note? }` is one
  surface, the footer's section colour edge to edge with no inner box:
  - a brand column: the site name over `text` (address and hours, editable);
  - a "Shop" column: the menu's links (`menuEntries`), titled by `linksTitle`;
  - a "Help" column: `help`, page links edited in the footer's Block tab like the menu list (add, remove, move,
    relabel; pages only, at most six). Deleting a page drops its link; renaming updates links without a label;
  - under a divider, `note`, the "© {year} {name}" line, last above the bottom padding.
  At 8 or more grid columns the columns take 6, 3 and 3 of 12 (4, 2 and 2 of 8); at 4 columns, or when a column's
  text doesn't fit, they stack. A column's title shows only over a non-empty list. Top and bottom padding are 48 px
  each (`space(2)`), the page adds no padding below the footer, and the columns start at the content's left edge.
- **Footer branding and social links (R45).** `SiteFooter` also has `mark?`, `tagline?`, `contact?`
  (`{ address?, hours?, email?, phone? }`), `social?` and `arrangement?`, all edited in the footer's Block tab
  (`ui/FooterBrandFields.tsx`, `ui/SocialList.tsx`, `ui/FooterStyles.tsx`); each edit is one undo step (typing
  coalesces per field) and is stored with the site:
  - **Brand mark:** a checkbox. The mark is the site's brand mark ("Logo (R50)" below): the site name's initial
    on a rounded square in the Look's mark colours, or the uploaded logo (`model/footerMarks.ts`, `model/logoMarks.ts`).
  - **Tagline** and **contact lines:** each optional, at most 80 characters, each word fitting one line (8 em)
    in every Look font; a line that breaks those rules shows the same warning as the info text and is not drawn.
  - **Social links:** picked from a fixed set (Instagram, Facebook, TikTok, X, YouTube, Pinterest, LinkedIn,
    Email), at most 8, one per platform; add, remove and move up or down. The value is an `http(s)://` URL, a
    handle (`@shop` becomes the platform's profile URL) or, for Email, an address (a `mailto:` link). A value of
    another form shows "Write a link starting with https://..." and is not drawn. An empty list shows no social row.
    Icons are bundled monochrome line drawings (`theme/socialIcons.ts`, CSS masks in the Look's title colour,
    accent on hover): no icon font or CDN, and no platform API. In Preview and Download they are plain anchors:
    profile links open in a new tab, Email opens the mail app; nothing else is sent.
  - **Copyright line:** `note` may hold `{year}` and `{name}` ("© {year} {name}", the default for a new footer
    and the starter), filled in with the current year and the site name wherever the footer is drawn. A note
    without tokens is shown as written, so an old site stays byte-identical until it is edited.
  - **Arrangement:** three choices, each shown as a real preview drawn with the site's Look, pages and footer
    (`ui/FooterStyles.tsx`): **Columns** (the default; brand, tagline, info, contact and social left, then the
    Shop and Help columns), **Centred** (the mark, brand, lines, links and icons each on the centre line) and
    **One row** (`row`: the brand, links and icons as one wrapping row, the note under the divider; the tagline,
    info and contact lines stay stored but aren't drawn). All three are part plans of the solver
    (`packages/layout/src/footer.ts`, SPEC 2.5 "Footer arrangements") checked by the independent verifier, so they
    follow the grid, the spacing scale and the theme roles, wrap or stack by rule on a phone, and verify with no
    overflow from 320 to 2560 px.
- **Footer migration.** A footer saved as one `text` (before R34) is rewritten when the site loads
  (`model/footerMigrate.ts`, from `siteStore.ts`), and saved at once, so it is not an undo step and edits made since
  are kept: a leading "(c) …" sentence becomes the `note` with ©, a trailing "Help: A, B, C." becomes Help links
  when every item names a page ("Contact us" links Contact with that label), and the rest is the info `text`.
- `site-top` and `site-footer` are reserved: a pasted or loaded block with either id gets a fresh one.
- **Every page has a top and a footer by default (R60).** `defaultSite(name)` starts with the top on and
  `newFooter(name)` in the footer's inverse section colour, like the starter (which is unchanged). The one
  exception is the engine explainer fixture (`?sample=engine`, for developers and the engine e2e scripts): with
  no stored site it keeps the bare site it always had, no top and no footer.
- **Stored** in localStorage under `layout-editor:site`, next to the pages. A browser with pages saved before
  sites existed gets `defaultSite`, named after the first saved menu bar's brand (else "My site"), so the top and
  footer are on. A page that has its own menu bar first (or its own footer last) keeps it, and the site's is not
  added on top of it.
- **Default footer migration (R60).** A site saved before R60 with no footer gets the default footer once, when
  it loads (`withDefaultFooter` in `model/siteStore.ts`), and is saved at once, so it is not an undo step. The
  migration is recorded under `layout-editor:site-version` (`2`), so from then on unticking "Show a footer on
  every page" is kept: the stored site has no footer and it stays off across reloads. Nothing before R60
  recorded that a user had chosen no footer, so a saved site without one could not be told apart from one that
  never had one. e2e: `e2e/builder-09-footer.cjs`.

## Rules

- Menu bars and footers stand alone in a full-lane row (SPEC), like headings, so the shared top spans the page.
- The top stays first and the footer last: they can't be dragged, moved with Alt+↑/↓, duplicated or deleted from
  a page, and no block can be dropped above the top or below the footer ("The top of every page stays first").
  The same drop rule serves the targets shown during a move and the drop itself.
- The top and footer are their own sections, so they can take a section colour from the current pack.

## UI

- Sidebar: the site's name at the top; **All pages** next to the page count.
- Sidebar scrolling (R30): two fixed regions, each with a heading that stays put and one `.side-scroll` list
  under it. The page list is capped at `min(38%, 240px)` and does not depend on the outline's length; "On this
  page" takes the rest. Both lists have the same inset and `scrollbar-gutter: stable`, so their tracks share one
  right edge with classic and overlay scroll bars alike. Revealing the current row (R25) scrolls only its own list
  (`ui/reveal.ts`), and a ticked First steps item keeps its hint's space, so nothing in the sidebar resizes on
  scroll, hover, selection, section change or page switch. In a narrow canvas the section bar (at its section's top
  right, `sections.md`) shrinks to fit: its "Try another layout" label folds into the icon. `e2e/builder-07-scrollbars.cjs`
  measures this at 1440 and 820 px, with classic and overlay scroll bars.
- Page list height (R31): a divider between the two regions (`ui/pagesSplit.ts`, a focusable `role="separator"`
  with `aria-valuenow/min/max`) sets the page list's height. Drag it, or focus it and use ↑/↓ (one page row),
  Page Up/Down (three rows), Home/End (the clamps); a double-click or Enter returns to the R30 default. The value is
  a max-height, so the list never grows past its last page; it is clamped so each region keeps its heading and two
  rows, re-clamped when the sidebar resizes (a taller window gives the chosen height back), and saved per browser
  under `layout-editor:pages-height`, applied before the first paint. Only a drag, a key or a reset changes it; every
  R30 guarantee still holds. `e2e/builder-07-sidebar-resize.cjs` checks it at 1440 and 820 px.
- Panel widths and spacing (R54, R55): both side panels are resizable from a handle on their inner edge (drag,
  arrow keys, Home/End, double-click or Enter to reset), saved per browser apart from the site; every gap in them is
  a step of one spacing scale, and choosers show short names under previews that fill the card
  (`docs/editor/sidebars.md`).
- All pages: a card per page (Home badge on the first, title, block count, "In the menu", Open, Delete), New
  page, and the site's settings. "In the menu" is off for a page not in the menu once it holds six links.
- Editing the menu (R33, R41): with the menu bar selected, its Block tab shows a **Menu bar** chooser, a real
  preview of each arrangement drawn with the site's Look, fonts and pages, the current one marked (a radio group;
  picking is one undo step and persists), and the menu's links as one draggable list; on the canvas the selected
  bar opens the same list in an editor beside it (R58, "One ordered list, edited in two places" above). Preview
  and Download follow the list: a menu or footer link goes to its page, and a compact bar's menu button opens the
  links (`export/liveNavbar.ts`, docs/editor/preview.md).
- The site's settings are also in the Style tab, and in the Block tab when the top or footer is selected. The
  selected top or footer shows a tab reading "Menu bar · every page".

## Logo (R50)

The site has one brand mark, shown in the menu bar (when asked), the footer (when its brand mark is on), the
editor's sidebar, the Site panel, Preview and Download.

- **Default: the initial.** Without an upload the mark is the site name's first letter or digit, in capitals, in
  the Look's heading font, on a rounded square (`model/logoMarks.ts`). Its colours are the first of the Look's pairs
  whose letter reads on the box at 4.5:1 and whose box stands out from the section at 3:1: the accent and its text,
  then the title colour on the surface, then the text colour on the page (`theme/markColours.ts`, the
  `--lp-mark` and `--lp-on-mark` variables in `theme/css.ts`). They are worked out per section colour, so a mark on
  a dark footer still reads. Renaming the site or changing the Look changes the mark at once.
- **Model.** `site.logo` is `{ top?: true, image?: { src, width, height } }` (`model/logo.ts`), absent by default,
  so a site without it stores, lays out and exports byte for byte as before. It is stored after `navbar`, before
  `backToTop` (`readSite` reads it in that order; a stored picture that isn't a PNG, JPEG, WebP or SVG `data:` URL
  is dropped).
- **In the menu bar.** "Show the logo in the menu bar" sets `top`. The menu block then gets `logo` m (SPEC 2.5): the
  mark is m/2 em wide and 1.5 em tall, before the name and half an em clear of it, and the brand's advance in every
  arrangement, and so the width where it collapses to the compact form, grows by (m+1)/2 em. m is 3 for the
  initial and for a square picture, `round(3·width/height)` for a wider one, at most 12. The solver lays it out and
  the verifier checks it independently, so every arrangement has no overflow from 320 to 2560 px.
- **Upload.** "Upload a logo…" in the Site panel (`ui/LogoFields.tsx`, `io/logoFile.ts`) takes a PNG, JPEG or WebP
  of at most 2 MB, or an SVG of at most 200 KB; any other file says "Choose a PNG, JPEG, WebP or SVG picture." or
  "This … is too big", and changes nothing. A raster picture is drawn down to at most 256 px on its longer side
  (never up) and stored as a PNG `data:` URL; an SVG is kept as uploaded, sized by its width and height or its
  viewBox. Nothing leaves the browser. The picture is shown as a CSS background or an `<img>`, so an SVG's scripts
  never run. Uploading is one undo step and also turns on the menu bar mark; **Remove** is one undo step and goes
  back to the initial.
- **Drawn everywhere.** The picture paints every brand mark box, contained with its shape kept (`logoCss`), in
  the canvas, Preview and Download. Download ships it inside the page and as the page's icon
  (`<link rel="icon">`, `export/html.ts`). The sidebar's site icon shows it too.

## Back to top (R47)

An optional floating button that takes a visitor back to the top of a long page (`model/backToTop.ts`,
`export/topButton.ts`, `ui/BackToTopFields.tsx`).

- **Setting.** "Back to top" in the site's settings, under the top and footer: **Off** (the default), **Round
  icon button** or **Icon and "Top"**, and, when on, the corner: **Bottom right** (the default) or **Bottom left**.
  Stored as `site.backToTop = { style: 'icon' | 'label', corner?: 'left' }`, just before `menu`; absent means off,
  so a site that never turned it on stores, lays out and exports byte for byte as before. Each change is one undo
  step (no coalescing) and persists with the site.
- **Size and place, from the scale.** The button is the scale's control size, a one-line chip (SPEC 2.5): 2 text
  lines high at the width's tier, in its body font and text size; the labelled style has one em of padding beside
  the label. It is fixed to the chosen bottom corner, one page **margin** in from the window's side and bottom, so
  it clears the edge on every device.
- **Colour.** No single role passes over every section colour (the title role over an accent or inverse section is
  1.0 to 3.6 : 1 in the packs), so it uses the inverse pair with an outline: a `title` fill, a `surface` arrow and
  label (14.9 to 21 : 1), and a 2 px ring in the page's `background` role. Over every section colour of every pack
  either the fill or the ring is at least 3 : 1 against the section (the non-text rule), checked by
  `test/backToTop.test.ts`; keyboard focus adds the accent focus ring.
- **Behaviour (Preview and Download).** Hidden, and not focusable, at the top; it fades in (200 ms, none under
  `prefers-reduced-motion`) once the visitor scrolls past one window height. Pressing it scrolls smoothly to the top
  (instantly under reduced motion) and moves focus to the top of the page: the menu bar's brand link when the page
  starts with one, otherwise the page itself. It is a `<button>` with `aria-label="Back to top"`, so it is in the
  tab order once shown. Near the bottom it lifts one **gutter** above the footer as the footer comes into view, and
  above the cart's bag when both are in the bottom right; it is inert while the cart drawer is open. There is no
  cookie banner in the editor's output.
- **Canvas.** With the setting on, the canvas draws a static marker of the button in its corner of the page's last
  screen, so the user sees where it will sit; it has no scroll behaviour and is skipped by the theme check.

Tests: `apps/editor/test/backToTop.test.ts` and `e2e/builder-07-back-to-top.cjs` (screenshots in
`docs/layout/e2e-screenshots/builder-07-back-to-top/`): hidden at the top, shown past one screen, Enter goes back to
the top and focuses the brand, contrast, side inset and footer clearance in Download at 1440, 820 and 390 px, the
left corner and label, one undo step per change, reload.

Tests: `apps/editor/test/site.test.ts`, `apps/editor/test/menu.test.ts`, `apps/editor/test/navbar.test.ts`,
`e2e/builder-07-site.cjs`, `e2e/builder-07-menu.cjs` and `e2e/builder-07-navbar.cjs` (screenshots in
`docs/layout/e2e-screenshots/builder-07-site/`, `builder-07-menu/`, the latter with `before-*` shots of the
read-only list and `after-*` shots of the editable one, and `builder-07-navbar/`: the chooser and each
arrangement at 1440 and 390 px). The navbar e2e checks the list against the bar's links, removing and adding (one
undo step each), a deleted page leaving the menu, every arrangement at 1440, 820, 390, 320 and 2560 px with 0
violations and no overflow, undo, reload and Preview's compact menu. `apps/editor/test/logo.test.ts` and `e2e/builder-07-logo.cjs`
(screenshots in `docs/layout/e2e-screenshots/builder-07-logo/`: the menu bar and footer at 1440, 820 and 390 px
before, with the initial, and with an uploaded logo, and Preview) check the default initial and its contrast, the
menu bar mark (one undo step), refused files, a wide PNG drawn down and painting every mark, every arrangement
with the logo at 0 violations, an SVG's viewBox, Remove, reload, the initial following the name and the Look, and
the logo in Preview and Download. `e2e/builder-07-undo-bytes.cjs` checks that undoing the menu bar mark and an
upload gives back the stored bytes.
`e2e/builder-09-menu-editing.cjs` (R58) drags links on the bar and in the panel, renames in place, removes a link,
adds a page and a web link, holds the six-link limit, moves a link with ↑ and ↓, checks one undo step per edit gives
back the identical site and layout, and checks that the bar's editor overlaps neither the bar nor its chrome and
clips nothing at 1440, 820 and 390 px; `e2e/builder-09-site-layouts.cjs` covers R59. Screenshots, `before-*` on
the old editor and `after-*` on the new one, are in `docs/layout/e2e-screenshots/builder-09-menu-editing/`.
