# Repeated items in the side panel (R51)

The Block tab's lists of like items used to show every field of every item at once: a button's label, a wide
remove box, "Links to" and the web address ran straight into the next button's. R51 gives these lists one shared
pattern (`ui/ItemRows.tsx`, `ui/items.css`).

## The pattern

- Each item is a **summary row**: its name and, in muted text, where it goes or what it is.
  - Buttons: "Shop coffee → Shop page", "Visit us → Visit us section", "Gift card → google.com ↗" for a web
    address (`model/buttonSummary.ts`). Automatic links name the guess.
  - Help links: "FAQ → FAQ page". Social links: the network's icon and name, then the handle.
  - Form questions: the question, then "Short text · Required · Only when …"; a section is a shaded row with
    its title.
- Small icon-only actions sit at the right of the row, level with its name, each with an `aria-label` that names
  the item ("Remove button 1 (Shop coffee)", "Move link 2 up").
- **Clicking a row opens it in place** to its fields. **One row is open at a time** in a list; opening one closes
  the other, and adding an item opens the new one. Which row is open is view state: it is never saved and never
  an undo step.
- Open fields are full width, each under its own caption, with space inside the row and 8 px between rows. The
  add control ("Add button", "+ Add link", "Add a social link", "+ Question", "+ Section") sits apart from the
  list, under it.
- A problem shows on the closed row too: the row shows a warning mark whose title says why, and the field
  shows its message when the row is open.
- Lists never scroll or overflow sideways. Names that don't fit are cut with an ellipsis, and the detail wraps to
  a second line, down to a 260 px panel (`.fieldset:has(.item-list)` drops the fieldset's `min-content` width).

Not changed: the Bars list is already one short line per item, so it keeps its own layout. The menu's links use
these rows too since R58, with a drag handle before the summary (`ItemRow`'s `handle`; `docs/editor/site.md`). The general panel, group and Site-section spacing are on one scale (`ui/space.css`,
`docs/editor/sidebars.md`, R54); these rows use its 8 and 12 px steps.

Storage, undo and the R48 link options are unchanged: the rows edit the same fields through the same edits.

## Long button labels

A composite label must fit on one line: at most 40 characters and 9 em in the widest font (SPEC limits,
`labelChars`, `labelEm`). Before R51 a longer label, for example "Join the coffee club", failed the whole block,
and the canvas showed "This block can't be shown" at every width. Now the editor shortens it for drawing
(`model/labelFit.ts`, `shortLabel`): the longest word prefix that fits, then "...". The page keeps the typed label;
the Block tab shows "Too long for one line: shows as "Join the coffee..."." under the field, and the block gets
the standard warning in the Block tab and the outline. The solver and the verifier see only labels that keep the
rule, so neither changed.

## Tests

- `apps/editor/test/panelItems.test.ts`: destination words, the open row after a removal, label shortening, and a
  hero with a long label laid out with a warning and 0 verifier violations at every width.
- `e2e/builder-07-panel-ux.cjs`: closed summaries, the remove action's size and place, one open row, full-width
  fields and spacing, Add opening the new row as one undo step, the footer lists and form questions, the long label
  at 1280 and 390, no sideways overflow at page width 390 or in a 260 px panel, and an unedited site saved
  byte-identically. Screenshots: `docs/layout/e2e-screenshots/builder-07-panel-ux/` (`before-*` from c68a724,
  `after-*`).
