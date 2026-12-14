# Grid: proportion, spacing, overlay and snapping

The builder shows the grid it lays blocks on and lets the author choose it, without ever placing a block by hand.
One ratio (the **proportion**) drives type sizes, spacing and two-way splits, as it always has (SPEC 3.5);
a new page input, **spacing density**, moves margins, gutters and gaps one step along the spacing scale. The
solver still decides every position, and the verifier still re-derives every table from the ratio.

## What the author sees

**Style tab, "Grid" section.**

- **Proportion.** One card per heuristic, replacing the "Type scale" select. Each card has a small diagram of a
  two-column split drawn from the real ratio (`1 / (1 + r)` of the width for the narrow column) and one plain
  line. Choosing a card sets the page heuristic.

  | Card | Preset | Split | Description |
  | --- | --- | --- | --- |
  | Golden | `golden` | 62 / 38 | Strong contrast between big and small. |
  | Fifth | `perfect-fifth` | 3 : 2 (60 / 40) | Open, with wide columns. |
  | Root two | `augmented-fourth` | √2 (59 / 41) | The proportion of A4 paper. Quiet and close-set. |
  | Fourth | `perfect-fourth` | 4 : 3 (57 / 43) | Even and steady, good for forms. |
  | Major third | `major-third` | 5 : 4 (56 / 44) | Gentle steps, for long reading. |
  | Minor third | `minor-third` | 6 : 5 (55 / 45) | The calmest: sizes close together. |

- **Spacing.** A three-way segmented control, Tight / Normal / Roomy. Normal is exactly today's output.
- **Live summary** under both, from the frame the layout uses at the current width, e.g. "12 columns ·
  32 px gutters · 56 px margins · 24 px between rows · 56 px before a heading at this width".

**Canvas.**

- A **Show grid** toggle in the toolbar, on by default while editing. Preview and Download never draw it.
- The overlay is drawn from the `WidthFrame` of the current width, the same object `placeLayout` positions the
  boxes with. `placeLayout` also checks that frame against the layout's own `frames` entry for that width, so
  the overlay can't drift from what the solver produced. It shows:
  - the margins, plus each column as a tinted strip, with the gutters left clear;
  - lane edges (text, wide, full) as thin lines;
  - ratio guides as dashed lines, for every lane that holds a row at this width (`k = ±1`) and the `k` of every
    ratio row on the page. These come from the solver's own `splitWidths`.
  - row gaps and section gaps as hatched bands, each labelled with its px value.
- The overlay redraws on every width change, including while the ruler is being dragged.

**Snapping.**

- **Resize.** Dragging a block's edge snaps to the nearest column edge or ratio guide in its lane, never to a
  free pixel. While dragging, the target is shown as a solid line (column edge) or a dashed line (guide), with
  a label such as "4 of 12 columns" or "φ guide". Letting go sets the block's `span` hint (twelfths, SPEC 2.6):
  - a column edge at `c` columns in an `n`-column tier sets the span whose preferred column count is `c`;
  - a guide sets the narrow or wide nominal span of that ratio split (3.6).

  The solver then chooses the actual row, so a block can't end up off the grid.
- **Drag.** Dropping a block (from its selection tab or the Add palette) on the left or right quarter of
  another block makes the two a pair: the left one gets the span of the snapped split, the right one gets the
  rest and `beside: true`. The split snaps to the column edge or ratio guide of that block's lane nearest the
  pointer, and a line labelled "Beside: …" marks it while dragging. The move or add is one undo step. Headings
  are never split; dropping on a heading, or on the middle half of any block, reorders as before.
- Hints count only from 8 columns (SPEC 2.6). At 4 columns the resize label and the Style tab's summary say
  "Widths apply on wider screens".

## Contract changes (SPEC)

- **2.1.** The page gets an optional `density`: `"tight"`, `"normal"` or `"roomy"`, with `"normal"` as the
  default. The editor omits it for Normal, so existing pages and layouts don't change byte for byte.
- **3.** `presets.json` gets `densities.tight` and `densities.roomy`: per tier, `margin`, `gutter`, `rowGap` and
  `sectionGap`. The tier used at `w` is the tier of 3.1 with these four fields replaced, and the layout's
  `frame` records carry them, so `frame` (6.3) checks them at every width.
- **3.5 (normative).** With `o` = -1, 0 or +1 for tight, normal or roomy, each value is
  `spacingScale[index(normal value) + o]`. The **8-column tier is the exception**: there only `rowGap` and
  `sectionGap` move, and margin and gutter stay at their Normal values.
- **Why the exception.** §8 pins the 8-column text lane between the 228 px measure (at 560 px, `clip.word`) and
  the landscape-phone image cap (up to 932 px, `cap.image`). That window is roughly `43 ≤ m + g/2 ≤ 52`, and
  one spacing step of either the margin or the gutter leaves it for at least one preset:
  - Tight overflows the cap in all six presets.
  - Roomy drops the lane below 228 px in all six.
  - Moving the gutter alone still fails 3 of the 12 preset × density cases.
- **3.4 / 6.3.** The gaps and margins are still members of `spacingScale` and multiples of `b`, now for every
  density.
- **8.** The feasibility proof gets a table of the text-lane and full-lane extremes over every heuristic ×
  density. The verifier's feasibility test builds `L*` for every heuristic × density.

## Enforcement

- **Solver.** `presetFor(heuristic, density)` returns the preset with the density's tiers, and nothing
  downstream changes.
- **Verifier.** `scales.ts` derives the density tables independently from `r`, and `presets.json` is rejected
  at load if they differ. `verify` uses the page's density for `frame`. New fixtures, for each density: a layout
  with a wrong gutter and one with a wrong row gap or section gap, each of which must fail `frame`.
- **Fuzz.** Page `i` uses density `i mod 3` and heuristic `floor(i / 3) mod 6`, so 100 pages cover all 18
  pairs at least 5 times. The run passes with 0 violations, 0 undo mismatches and 0 full-solve mismatches.
- **Design proof.** A density dimension: each heuristic is measured at Tight and Roomy as well as Normal. New
  per-density checks: every measured gutter between adjacent boxes equals the density gutter, every row gap
  and section gap equals the density gap, and the measured margins equal the density margins. The extra shots
  are `sample-<heuristic>-<density>-<width>.png` at 390, 820 and 1315 px, and the self-test adds red cases: a
  Roomy page measured against the Normal and Tight designs must fail on gutters and gaps.

## Tests

- **Unit, solver and verifier.** The density tables equal the 3.5 derivation (and differ from Normal only
  where allowed). The feasibility test runs over heuristic × density. Wrong-gutter and wrong-gap fixtures fail
  `frame`. Insert-then-delete stays identical with a density set.
- **Unit, editor.**
  - Snap targets: column edges, plus guides for `k = ±1, ±2` of the box's lane.
  - Nearest-target choice.
  - Column count ↔ span hint, both ways.
  - Guide → nominal span.
  - The density round-trips through storage and `derivePage`, and Normal is omitted.
- **e2e `builder-05.cjs`.**
  - Switch proportion and density; the summary and the frame change.
  - Toggle the grid; it's absent in Preview.
  - Drag-resize a block; the snap line is on a column edge or guide, and the resulting span hint gives a box
    whose edge lies on a column edge or guide.
  - Sweep the width (390–1920 px) under three proportion × spacing pairs, and drag the width ruler; the
    overlay's columns, lanes, guides and gap bands equal the design recomputed by `e2e/design-proof/model.cjs`,
    and every box edge lies on a column edge or guide.
  - Drop a block on the right quarter of another; the pair shares a row and splits at the snapped x.
  - `Verified: 0 violations`.
  - Screenshots go to `docs/layout/e2e-screenshots/builder-05/`.
