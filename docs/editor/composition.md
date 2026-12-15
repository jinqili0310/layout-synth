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

The section bar's "Try another layout" now asks for the next solver variant of that section only (SPEC 2.6),
so the rows above it keep their places. The same section always gives the same sequence, and undo goes back.

## Checks

- `apps/editor/test/starter.test.ts`: every starter `beside` pair shares a row at 1440 and 820 px.
- `apps/editor/test/hints.test.ts`: composition is stored and passed on; bleed asks for and returns the width.
- `e2e/builder-07-composition.cjs`: the same acceptance in the browser on every starter page (13 of 68 pairs
  were stacked on the old site), the hero, Composition, bleed and slant with 0 verifier violations, and the
  section's Try another. Screenshots: `docs/layout/e2e-screenshots/builder-07-composition/`.
