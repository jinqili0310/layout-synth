# Layout synthesizer: row cost and search (session 2)

This document defines how `@storefront/layout` chooses rows at one viewport width. `SPEC.md` is the
contract (what a valid layout is); this is the policy (which valid layout is preferred). The source is
`packages/layout/src/cost.ts` (weights and terms), `fit.ts` (one block in one box), `row.ts` (one row),
`search.ts` (the dynamic programme) and `solver.ts` (the API).

Every cost is a non-negative integer. Totals stay far below 2^53, so arithmetic is exact, and the
tie-break below alone decides between layouts of equal cost. The layout is therefore a pure function of
the page and the width, which sessions 3 and 4 rely on.

## 1. A row

A row is a run of 1 to 4 consecutive non-heading blocks (`MAX_ROW_BOXES`), a lane, and a composition of the
lane's columns into one span per block (left to right, in page order). Its boxes sit on consecutive columns
from the lane's first column, so the row fills its lane by construction (`fill.lane`, `overlap`,
`align.column`). A heading always has a row of its own: the `full` lane, one box, height
`lines * lineHeight`, cost 0.

### 1.1 Feasibility

For a box of width `W` (SPEC 5.1) each block allows an interval of row heights:

| Block | Allowed `H` | Infeasible when |
| --- | --- | --- |
| text | `need` to `need + lineHeight`, `need = lines * lineHeight` (SPEC 4) | a word overflows the measure; `W` outside `[minWidth, maxWidth]` |
| image | `ceil(100 ad W / ((100 + t) an))` to `min(floor(100 ad W / ((100 - t) an)), cap(w))` | the interval is empty; `W` outside `[minWidth, maxWidth]` |

The row's interval is the intersection, narrowed to multiples of the baseline `b`:
`[ceilTo(lo, b), floorTo(hi, b)]`. If it is empty the row does not exist. A feasible row therefore passes
`align.baseline`, `clip.text`, `clip.word`, `dead.slack`, `clip.crop`, `clip.width` and `cap.image`.

### 1.2 Height

Within the interval the row takes the height with the least *height cost* (slack plus crop, below). That
cost is piecewise linear in `H` and concave between breakpoints (each image's uncropped height
`ad * W / an`), so only these candidates are tried: both ends, and for each image the multiples of `b` just
below and above its uncropped height. Candidates are tried from the smallest; a later one must be strictly
cheaper to win, so ties go to the shorter row.

### 1.3 Cost terms

| Term | Weight (`WEIGHTS`) | Value | Why |
| --- | --- | --- | --- |
| row | 1000 | per row | Rows are not split needlessly; pairing must earn its keep. |
| lane | 150 | per step beyond `text` (wide 150, full 300) | Content stays in the reading lane unless a wider lane pays for itself. |
| text pair | 2500 | per text box beyond the first in a row | Paragraphs read best stacked; side by side only when the measure is far off. |
| harmony | 1 | for each pair of adjacent spans `a, b`: `min(floor(1000 \|a - b\| / min), floor(1000 \|max q - min p\| / (min q)))` with `p:q` the preset's `split` | Spans prefer 1:1 or the heuristic's ratio (golden 8:5, perfect fourth 4:3, ...). |
| measure | 2 | `d^2`, `d` = characters per line outside `[45, 75]` (`MEASURE_RANGE`), for text of 2 or more lines | Comfortable line length. Characters per line = `floor((W - 1) * 2048 * chars / (size * units))`. |
| image comfort | 1/4 | `floor(s^2 / 4)`, `s` = shortfall of `W` below `max(160, floor(contentWidth / 4))` | Images are not squeezed into slivers. |
| slack | 4 | per px of `H - need` in each text box | Text boxes end close to their last line. |
| crop | 2 | per per-mille of image area cut: `floor(1000 \|an H - ad W\| / max(an H, ad W))` | Images keep as much of themselves as possible. |

Weights are hand-tuned against the hand-checked cases in `packages/layout/test/search.test.ts` (for
example, at 1440 px a lone paragraph runs 87 characters a line in the text lane, which costs 288; text pair
is set so two such paragraphs still stack rather than sit in two 57-character columns).

## 2. Search

Headings are hard breaks: the page splits into runs of non-heading blocks, and each run is solved alone.
For a run of `n` blocks:

```
best[0] = 0
best[i] = min over k = 1 .. min(4, i) of best[i - k] + rowCost(blocks i - k .. i - 1)
rowCost  = min over lanes, then over compositions of the lane's columns into k spans
```

The cost of a layout is the sum of its rows' costs (headings cost 0).

**Tie-break (fixed).** Every minimum keeps the first candidate and replaces it only with a strictly cheaper
one, in this order:

1. `k` ascending (the shorter last row wins; applied recursively from the end of the run).
2. Lanes `text`, `wide`, `full`; a lane whose columns repeat an earlier lane is skipped (at 4 columns all
   three lanes are the same columns, so only `text` is used).
3. Compositions in lexicographic order of spans (`[1,5]` before `[2,4]`).
4. Heights ascending (1.2).

**Bounding.** A row is abandoned once its partial cost reaches the best total it would have to beat
(`best[i] - best[i - k]`, or the best row found so far). Terms are non-negative, so an abandoned row could
not have won under the strict tie-break; bounding never changes the result. `test/search.test.ts` checks the
DP against an exhaustive search on small pages.

Every run has a feasible layout (one block per row in the text lane, SPEC 8). If none is found the solver
throws `layout.infeasible`.

## 3. API (for sessions 3 to 5)

```ts
import { createSolver, solveAt, layoutAt, serializeLayout } from '@storefront/layout';

const solver = createSolver(page);   // validates (SPEC 2.4) and measures text once; throws layout.invalid-page
solver.at(w);                        // WidthSolution, throws layout.invalid-width outside 320..2560
solver.rowAt(w, start, end, { lane, spans });  // RowChoice | undefined: one row, for costing and tests

solveAt(page, w);                    // createSolver(page).at(w)
layoutAt(page, w);                   // layout/1 with one piece [w, w]
serializeLayout(layout);             // canonical JSON (SPEC 5.2 key order, no whitespace)
```

- `WidthSolution { w, frame: WidthFrame, rows: SolvedRow[], cost }`
- `SolvedRow { lane, height, boxes: [{ block, col, span, fontSize? }], cost }`
- `RowChoice { lane, spans, height, cost }`

`layoutAt` covers only `w`, so the verifier also reports `coverage.width` for every other width by design.
Session 3 builds pieces from `solver.at(w)` across widths.

## 4. Performance

A 1,000-block random page (up to 200 words per paragraph), Apple M4 Max, Node 26.0.0, one width after the
solver is created (`packages/layout/test/performance.test.ts`):

| Width | Time | Rows |
| --- | --- | --- |
| 320 (4 columns) | 3 to 7 ms | 966 |
| 918 (8 columns) | 11 to 16 ms | 816 to 837 |
| 1440, 2560 (12 columns) | 21 to 27 ms | 760 to 769 |

Solving every width from 320 to 2560 independently would take about a minute for such a page; session 3
should exploit that the solution is piecewise constant in `w`.

## 5. Known limits

- Weights are heuristic; they are tuned so the hand-checked optima hold, not derived from a model of taste.
- At 4 columns there is one distinct lane, so narrow screens are close to one block per row.
- Portrait images need a large crop tolerance (SPEC 2.4) and usually take the text lane alone.
- At `w = 918` (golden, augmented fourth) an image alone in the text lane has 1 px of room under the cap.
