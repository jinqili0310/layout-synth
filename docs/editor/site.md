# The site

The editor edits a site, not loose pages: a site has a **name**, an ordered list of **pages** (the first one is
Home), an optional **top of every page** (a menu bar) and an optional **bottom of every page** (a footer). The top
and footer are edited once and shown on every page, on the canvas, in Preview and in Download.

## Model

- `apps/editor/src/model/site.ts`: `Site { name, top, footer?, hidden?, tones?, menu? }`. Pages never store the site's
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
  page, and the site's settings. "In the menu" is off for a page not in the menu once it holds six links.
- Editing the menu (R33): with the menu bar selected, its Block tab lists the links. Each row has a label field
  (empty means the page title, shown as the placeholder), a page picker, ↑/↓ and ×; "+ Add link" picks a page not
  yet in the menu. On the canvas, the selected menu bar shows a × on each link (on hover, and on keyboard focus)
  and a "+" after the last link that opens the same page picker. Preview and Download follow the list: a menu or
  footer link goes to its page.
- The site's settings are also in the Style tab, and in the Block tab when the top or footer is selected. The
  selected top or footer shows a tab reading "Menu bar · every page".

Tests: `apps/editor/test/site.test.ts`, `apps/editor/test/menu.test.ts`, `e2e/builder-07-site.cjs` and
`e2e/builder-07-menu.cjs` (screenshots in `docs/layout/e2e-screenshots/builder-07-site/` and `builder-07-menu/`,
the latter with `before-*` shots of the read-only list and `after-*` shots of the editable one).
