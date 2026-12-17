# Composition and heroes (G3)

The contract is SPEC 2.5 (hero), 2.8 (composition) and 5.1 (how centred, bleeding and slanted boxes are drawn).
This page says how the editor exposes them.

## Composition (Style tab)

Three choices, stored on the page (`doc.composition`; Calm is stored as absent, so older pages keep their bytes):

| Choice | Rows that may be centred | Pictures run to the page edge | Pictures cut on a slant |
| --- | --- | --- | --- |
| Calm | rows where a block asked to sit beside the one before | no | no |
| Lively | as Calm, or any row with a picture | no | no |
| Daring | every row of two or more boxes | yes | yes |

It only applies in tiers of 8 or more columns; on phones blocks stack as before. It changes no cost and no size
rule, so the solver still decides every position and the verifier checks the same rules. A row is centred only
when drawing it from the top would leave dead space, which is how a picture and a short text sit side by side.

A picture only bleeds where it touches the first or last column, so in Daring a picture in the wide lane is
slanted but stays inside the content. To make one run to the edge, select it and set **Run to the page edge**
to On (Block tab): that also asks for the full width (`span: 12`), and turning it off again gives the width
back. **Slanted edge** cuts the edge that faces its neighbour, or the bottom edge when it is alone. Both rows
have a third choice, Page, which follows the page's composition.

## Hero

A hero is one block: a title in the display font, an optional sentence and up to three buttons, in the wide
lane with a default span of a half (`docs/editor/block-widths.md`). The starter's Home opens with one and puts
the cup picture beside it; the section it opens takes the hero's title as its name.

## Try another layout

The section bar's "Try another layout" opens a picker (`LayoutPicker.tsx`, a modal dialog with a focus trap that
returns focus to the button, and a labelled listbox) of the layouts the section can take. Rows above and below
the section keep their places. Each option is a whole document after the pick (`model/variants.ts`):

- **Current**: the section as it is, marked "Current" and selected when the picker opens.
- **Section styles** (`packages/layout/src/styles.ts`): named, deterministic rule sets that rewrite only the
  section's `beside` and `span` hints (SPEC 2.6) and its reading order. Only the styles that suit the section's
  blocks are offered:

  | Style | Rule | Offered when |
  | --- | --- | --- |
  | Stacked | every block in its own row, 8 of 12 columns, centred in the wide lane | always |
  | Picture left / Picture right | each picture beside its text, a half each, on that side | a picture is next to a text |
  | Zigzag | as above, the side alternating | two or more such pairs |
  | Split ⅓–⅔ / Split ⅔–⅓ | blocks two at a time, 4 + 8 or 8 + 4 columns | two or more blocks |
  | Feature | the first block wide (8) beside the second (4), the rest three across | three or more blocks |
  | Grid, 2 / 3 / 4 across | rows of n; picture-and-text pairs give a row of pictures over a row of their texts | at least n blocks (or n pairs) |
  | Banner | the first picture the full width (12), the rest stacked below | a picture and another block |
  | Mosaic | blocks in pairs, cycling 8 + 4, 4 + 8, 6 + 6 | two pictures and four blocks |

  Headings, menus, footers, dividers and banners stand alone (SPEC 3.3): a style never hints or moves them, and
  styles each run between them on its own. Styles are computed from the order the section had before the first
  style was picked (kept in `doc.styles`), so going from one style to another does not depend on the one before.
- **Cost profiles**: the other solver variants (SPEC 2.6) of the current arrangement, as before.

The solver lays every option out, so rows fill their lane and sizes snap to the scale. Hints only count in tiers of
8 or more columns, so every style collapses on phones by rule. A banner's picture runs to the page edge only where
the Composition allows it (Daring, or the block's own **Run to the page edge**).

Options are solved in a worker of their own (`useOptionSolver.ts`) as incremental edits of the current page, for
that section only, in two passes: first every layout, then each layout's verifier verdict at every width. Options
that lay out the section the same way are shown once (the current one wins, then the first in the order above).
Any option whose verdict has violations is dropped, so every option offered has 0 violations. Each label is the
style's name, or for a cost profile one derived from the boxes ("Picture left", "Stacked", "2 across", "Wide
picture"…, `model/optionLabels.ts`), with no AI. Each option has a thumbnail: the solver's result drawn with the
page's theme, fonts and pictures at the canvas width. The header shows "Finding layouts… x of y solved", then
"N layouts · verifying k more…". While a section or block is selected the option worker loads the page in the
background, so opening the picker on a big page does not wait for a first full solve.

**Live preview.** Hovering an option, or focusing it with the arrow keys, draws its layout on the canvas
(`previewLayer.ts`): the real solved boxes, sliding into place with transforms (180 ms, one update per animation
frame, the newest request wins). Motion is skipped under prefers-reduced-motion or above 400 boxes. No option
needs a new solve when you move between them. Enter or a click picks the previewed option. That is one edit, one
undo step, and it persists, and the committed layout is the one previewed. Moving the pointer off the list goes back
to the focused option. Escape, or closing the picker in any way without a pick, draws the page again, with no
history entry and no storage write. Preview frames are never stored. A page
whose sections were never restyled keeps its bytes (`doc.styles` and the hints change only on a pick).

`previewLayer.ts` is the shared transient layer for any "show a candidate, then commit or cancel". The live drag
(docs/editor/grid.md, "Live drag") draws its frames through it too:

- `usePreviewLayer<F extends PreviewFrame>(placement) → { frame, show(frame | undefined), commit(), cancel(),
  switchMs }`, where `PreviewFrame = { key, placement, blocks, violations? }`. `show` is coalesced per animation frame. `commit`
  keeps the frame until the editor's placement changes (no flicker back). `cancel` drops it.
- `useBoxMotion(rootRef, key)`: FLIP of the canvas's `.lp-box[data-block]` elements when `key` changes. The
  rects come from the boxes' inline styles after every render, so a preview starts from the page as it is now.
  Going back to the page (`key` undefined) is at once, so Escape restores the page exactly and a box is never
  pressed mid-slide.
- `Canvas` draws `frame.placement` and `frame.blocks` in place of the page's, and marks the page `data-preview`.

**Speed** (production build, Apple M4 Max, `e2e/builder-07-variants.cjs`):

| Page | Options | All laid out | All verified | Switch (DOM / painted) | Slowest frame | Main thread per frame |
| --- | --- | --- | --- | --- | --- | --- |
| Home | 12 | 0.59–0.72 s | 1.3–1.5 s | 15–19 / 28–34 ms | 16.8 ms, 0 long tasks | 1.3–1.5 ms |
| 1,000 blocks, cold | 13 | 3.4 s | 12.5 s | 21 / 29 ms | 16.8 ms, 0 long tasks | 2.2 ms |
| 1,000 blocks, page loaded in the background | 13 | 0.71 s | 10.3 s | 23 / 34 ms | 16.8 ms, 0 long tasks | 2.3 ms |

TypeScript in a worker is enough: switching needs no solve and stays far under 100 ms, and no frame is dropped.
Rust or WebAssembly would be worth it only if switching passed 100 ms, frames dropped, or options took over
about 1 s to appear on a loaded page. The one slow step is the first full solve of a 1,000-block page in the
option worker. Loading the page in the background hides it, and Rust might make it 3–10 times faster.

## Checks

- `apps/editor/test/starter.test.ts`: every starter `beside` pair shares a row at 1440 and 820 px.
- `apps/editor/test/hints.test.ts`: composition is stored and passed on; bleed asks for and returns the width.
- `e2e/builder-07-composition.cjs`: the same acceptance in the browser on every starter page (13 of 68 pairs
  were stacked on the old site), the hero, Composition, bleed and slant with 0 verifier violations, and the
  section's Try another. Screenshots: `docs/layout/e2e-screenshots/builder-07-composition/`.
- `packages/layout/test/styles.test.ts`: each style's rule, which styles suit which blocks, standing-alone blocks
  untouched, and every style laid out with 0 violations.
- `apps/editor/test/variants.test.ts`: options, de-duplication, labels, a pick is one undo step and a cancel
  changes nothing.
- `e2e/builder-07-variants.cjs`: the picker on the starter pages at 1440 and 820 px (at least 5 distinct styles,
  0 violations at 1440, 820 and 390 px), the live preview on hover and focus, pick, undo and Escape, keyboard and
  focus return, and the timings above. Screenshots: `docs/layout/e2e-screenshots/builder-07-variants/`.
- `yarn layout:fuzz`: about a third of the pages are restyled (`styledBlocks`); 100 pages, 0 failures.
