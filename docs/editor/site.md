# The site

The editor edits a site, not loose pages: a site has a **name**, an ordered list of **pages** (the first one is
Home), an optional **top of every page** (a menu bar) and an optional **bottom of every page** (a footer). The top
and footer are edited once and shown on every page, on the canvas, in Preview and in Download.

## Model

- `apps/editor/src/model/site.ts`: `Site { name, top, footer?, hidden?, tones? }`. Pages never store the site's
  blocks. `composePage` adds the top (id `site-top`) first and the footer (id `site-footer`) last to the page the
  editor shows; `splitPage` takes them out of an edited page again. A changed brand becomes the site's name, a
  changed footer text the site's footer, and a section colour on either is kept on the site.
- **Undo.** The site is part of the page's history (`useDocuments.ts`, its `Aux` state): every undo step holds the
  page and the site before the edit, so a site edit (the name, the top or footer on or off, the footer text, a
  page left out of the menu) is one undo step, and undo gives back the identical site and so the identical layout.
  Renaming another page from All pages is a step too; it also holds that page's old title. Typing into the name,
  the footer text or a page title is one step per run of typing, like typing into a block. Switching pages starts
  a new history, as before.
- **Links follow the pages.** The menu's links and the footer's links are the titles of the pages not left out of
  the menu ("In the menu" on each page's card), in page order, at most six (the menu bar's limit, SPEC 2.5). A
  title too long for a label (SPEC 2.5: 40 characters, 9 em) loses words from its end until it fits.
- `site-top` and `site-footer` are reserved: a pasted or loaded block with either id gets a fresh one.
- **Stored** in localStorage under `layout-editor:site`, next to the pages. A browser with pages saved before
  sites existed gets a site named after the first saved menu bar's brand (else "My site") with the top and footer
  **off**, so no saved page changes until the user turns them on. A page that has its own menu bar first (or its
  own footer last) keeps it, and the site's is not added on top of it.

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
  scroll, hover, selection, section change or page switch. In a narrow workspace the section bar shrinks to fit
  (its "Try another layout" label folds into the icon) instead of covering the sidebar. `e2e/builder-07-scrollbars.cjs`
  measures this at 1440 and 820 px, with classic and overlay scroll bars.
- Page list height (R31): a divider between the two regions (`ui/pagesSplit.ts`, a focusable `role="separator"`
  with `aria-valuenow/min/max`) sets the page list's height. Drag it, or focus it and use ↑/↓ (one page row),
  Page Up/Down (three rows), Home/End (the clamps); a double-click or Enter returns to the R30 default. The value is
  a max-height, so the list never grows past its last page; it is clamped so each region keeps its heading and two
  rows, re-clamped when the sidebar resizes (a taller window gives the chosen height back), and saved per browser
  under `layout-editor:pages-height`, applied before the first paint. Only a drag, a key or a reset changes it; every
  R30 guarantee still holds. `e2e/builder-07-sidebar-resize.cjs` checks it at 1440 and 820 px.
- All pages: a card per page (Home badge on the first, title, block count, "In the menu", Open, Delete), New
  page, and the site's settings.
- The site's settings are also in the Style tab, and in the Block tab when the top or footer is selected. The
  selected top or footer shows a tab reading "Menu bar · every page".

Tests: `apps/editor/test/site.test.ts`, `e2e/builder-07-site.cjs` (screenshots in
`docs/layout/e2e-screenshots/builder-07-site/`).
