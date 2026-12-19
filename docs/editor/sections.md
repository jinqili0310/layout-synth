# Sections and the outline

A page is a run of **sections**. A section starts at a heading (a Title or a Heading) and runs up to the next
one; the blocks before the first heading make the "Intro" section. The site's top (`site-top`) and footer
(`site-footer`) are sections of their own, shared by every page. Sections are not stored: they are derived from
the block list (`apps/editor/src/model/sections.ts`), so they can never disagree with the page.

## The outline ("On this page")

`apps/editor/src/ui/OutlineTree.tsx` lists the page grouped by section:

- a **section row** for each section: the section colour as a dot, the name (the heading's text, "Intro", "Top of
  every page" or "Footer") and the number of blocks; the shared top and footer are tagged "every page";
- the section's **blocks** nested under it, in page order, each once; they still select on click and reorder by
  dragging, as before;
- an **"Add block"** slot at the end of each section of the page (not on the shared top and footer, which are
  edited in Style → Site). It selects the section, sets the next block's place after the section's last block and
  opens the Add tab, so the next block added lands at the end of that section.

## Selecting a section

A click on a section row selects the section (`useSectionSelect.ts`). Selection is UI state only; nothing is
saved.

- The canvas draws a frame around exactly the section's blocks, with a tab "Section · name" and its own "Add
  block" button. The section bar at the section's top right shows the name, and its colour swatches and "Try
  another layout" apply to that section.
- Gaps inside the selected section are not drawn or hit while it is selected: the frame is chrome, and chrome wins
  (as for a selected block, see `spacing.md`).
- Selecting a block or a gap, Escape and a click on the page background clear it.

## Where the bar sits

The section bar (R57; `ui/SectionAnchor.tsx`, `model/sectionBarPlace.ts`) sits on the canvas at the top right of
the section it acts on, 12 screen px inside the section's edges, and scrolls with it. While a section's top is
scrolled out of view the bar sticks 12 px below the top of the canvas view (CSS `position: sticky` inside an anchor
box over the section's span), but it never leaves the section: as the section's bottom comes up, the bar is pushed
up with it, and the next section's bar takes over when the current section changes.

- It never covers block content or other editor chrome (R61): the blocks of its section, the selected block's
  outline, tab, + buttons and handles, a selected gap, and the Menu links popover. It takes the first of these
  places that is free:
  1. **inside** the section's top right, in the first free stretch of its right column (sticky as above);
  2. **above** the section's top edge, right-aligned on the line of the selection tab;
  3. **below** the section's bottom edge, only when that place shows (not while the section's top is scrolled away,
     nor past the view's bottom);
  4. **beside** the page, in the canvas to the page's right, when the canvas is wide enough;
  5. **rail**: folded into a 28 px vertical strip in the gutter just right of the page, with the swatches in a
     column; the section's name then shows as a tooltip;
  6. otherwise the nearest free spot.
  While the section's top is scrolled out of view, the same order is tried against the visible part of the
  section, so the bar stays on screen. `data-where` on `section-anchor` names the place.
- Its tooltips (and the swatches' and "Try another layout"'s) come from `ui/Tip.tsx`, not the browser's `title`:
  they sit under the control, flip above it near the window's bottom, and are clamped inside the window.
- It is hidden while a block is dragged, and is not drawn in Preview.
- In a narrow canvas it shrinks to fit: the name is cut short and "Try another layout" folds into its icon.

`e2e/builder-09-section-anchor.cjs` checks this at page widths 390, 820 and 1440, at every device size and in an
820 px window, at a stop in every section and in a sweep of the scroll. `e2e/builder-10-chrome-overlap.cjs` checks
that the bar covers no block and no chrome for the top, a middle section and the footer in a 1180 px window, at page
widths 390, 820, 1180 and 1440, zoomed out to 18% or less, at scroll stops every 200 px and on the website sample, and that its tooltips stay
inside the window.

## Which section the bar names

The section bar always names the section its name, swatches and "Try another layout" act on
(`model/readingSection.ts`, `ui/useBarSection.ts`):

- A selected block or section wins while any of it is on screen. Scrolling never clears the selection; once the
  selection is scrolled out of view, the bar follows the scroll.
- Otherwise the bar names the section crossing the reading line, a third of the way down the canvas view. A section
  reaches halfway to its neighbours, so every line position belongs to exactly one section. At the very top and
  bottom of the scroll it names the first and last section. Near either end the line slides to the view's edge
  (`readingLine`): over the first third of a view of scroll it comes in from the top edge, and over the last two
  thirds it moves down to the bottom edge, so a short section next to the first or last one is still named before
  the scroll runs out.
- Hysteresis: the current section is kept until the line is 24 screen px past its edge, so the bar does not
  flicker at a boundary.
- The shared "Top of every page" and "Footer" are skipped while scrolling (at the top, the line sits on the first
  section of the page itself); they are named only when selected.
- Scroll is read once per animation frame from the canvas's scroll listener, in screen px through the current zoom;
  the editor's state changes only when the named section or the selection's visibility changes.

This is the editor's one **current section** (`useSections` `key`). Everything that shows "which section you are
on" reads it and none computes its own: the section bar names it, and the "On this page" outline marks its row
"you are here" (a ringed dot and a short bar at the row's left edge, `aria-current="location"`), apart from the
selection's blue fill, so both can show at once. When the current section changes, its outline row is scrolled
into the sidebar's view if the outline overflows, and again when the list's box gets shorter (a window resize or
the sidebar divider). Clicking a section row selects the section and scrolls the canvas
to it; the same selection and hysteresis rules then apply, so the click and the scroll never disagree.

## New section

A **"+"** in the canvas's left gutter sits at every section boundary and after the last section of the page
(above the shared footer). Hovering or focusing it draws a line across the page with the label "New section". A
click inserts an empty Heading there and starts typing its name: the heading opens the new section, and what is
typed becomes the section's name. It goes through the editor's insert path, so it is one undo step and the
solver places it like any other heading (no geometry is set by hand).

## Checks

- `e2e/builder-07-current.cjs` (screenshots in `docs/layout/e2e-screenshots/builder-07-current/`): sweeping Home
  at 1440 and 390 px, the bar and the outline's marked row name the same section at every stop; a red case where
  only one of them is left on the previous section is caught; clicking a section row scrolls there and both
  follow; in a short window the marked row stays in the sidebar's view. `e2e/builder-07-section-bar.cjs` asserts
  the outline's marker alongside the bar in its scroll and selection cases.

- `apps/editor/test/sections.test.ts`: groups, names, the end of a section, the new-section spots and spans.
- `e2e/builder-07-outline.cjs` (screenshots in `docs/layout/e2e-screenshots/builder-07-outline/`): the outline's
  groups are the page's, in order; a selected section's frame holds exactly its blocks and its colour band, no gap
  reaches into it, and Escape or a block selection clears it; "+ New section" at a boundary and at the end, typing
  names the section, Verify passes and one undo gives back the identical outline and layout; "Add block" from the
  outline and from the frame adds at the end of that section.
