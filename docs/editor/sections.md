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
  block" button. The section bar above the page shows the name, and its colour swatches and "Try another layout"
  apply to that section.
- Gaps inside the selected section are not drawn or hit while it is selected: the frame is chrome, and chrome wins
  (as for a selected block, see `spacing.md`).
- Selecting a block or a gap, Escape and a click on the page background clear it.

## New section

A **"+"** in the canvas's left gutter sits at every section boundary and after the last section of the page
(above the shared footer). Hovering or focusing it draws a line across the page with the label "New section". A
click inserts an empty Heading there and starts typing its name: the heading opens the new section, and what is
typed becomes the section's name. It goes through the editor's insert path, so it is one undo step and the
solver places it like any other heading (no geometry is set by hand).

## Checks

- `apps/editor/test/sections.test.ts`: groups, names, the end of a section, the new-section spots and spans.
- `e2e/builder-07-outline.cjs` (screenshots in `docs/layout/e2e-screenshots/builder-07-outline/`): the outline's
  groups are the page's, in order; a selected section's frame holds exactly its blocks and its colour band, no gap
  reaches into it, and Escape or a block selection clears it; "+ New section" at a boundary and at the end, typing
  names the section, Verify passes and one undo gives back the identical outline and layout; "Add block" from the
  outline and from the frame adds at the end of that section.
