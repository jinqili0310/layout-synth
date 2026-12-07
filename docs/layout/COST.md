# Layout synthesizer: row cost, search and pieces (sessions 2 and 3)

This document defines how `@storefront/layout` chooses rows at one viewport width. `SPEC.md` is the
contract (what a valid layout is); this is the policy (which valid layout is preferred). The source is
`packages/layout/src/cost.ts` (weights and terms), `fit.ts` (one block in one box), `row.ts` (one row),
`search.ts` (the dynamic programme), `piecewise.ts` (pieces across widths, section 5) and `solver.ts` (the
API).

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

**Evaluation.** `RowTable` (`row.ts`) evaluates rows for the search at one width: each block's fit in each
(column, span) is computed once per width, and the row, lane and harmony costs of every composition come from
a per-tier table, so a placement whose static cost already reaches the bound is skipped with one comparison
(as is a whole lane when its cheapest composition does). It visits candidates in the same order with the same
bounds as the plain `evaluateRow` behind `rowAt`, so it returns the same rows; session 3 checked its output
against session 2's at 4,217 (page, width) pairs, identical byte for byte, and the exhaustive-search test runs
over `rowAt`.

**Bounding.** A row is abandoned once its partial cost reaches the best total it would have to beat
(`best[i] - best[i - k]`, or the best row found so far). Terms are non-negative, so an abandoned row could
not have won under the strict tie-break; bounding never changes the result. `test/search.test.ts` checks the
DP against an exhaustive search on small pages.

Every run has a feasible layout (one block per row in the text lane, SPEC 8). If none is found the solver
throws `layout.infeasible`.

## 3. API (for sessions 3 to 5)

```ts
import { createSolver, solve, evaluateLayout, solveAt, layoutAt, serializeLayout } from '@storefront/layout';

const solver = createSolver(page);   // validates (SPEC 2.4) and measures text once; throws layout.invalid-page
solver.at(w);                        // WidthSolution, throws layout.invalid-width outside 320..2560
solver.layout();                     // layout/1, every width 320..2560, canonical (section 5)
solver.rowAt(w, start, end, { lane, spans });  // RowChoice | undefined: one row, for costing and tests

solve(page);                         // createSolver(page).layout()
evaluateLayout(layout, w);           // { piece, rows: [{ lane, height, boxes }] }: the rows at w, heights resolved

solveAt(page, w);                    // createSolver(page).at(w)
layoutAt(page, w);                   // layout/1 with one piece [w, w]
serializeLayout(layout);             // canonical JSON (SPEC 5.2 key order, no whitespace)
```

- `WidthSolution { w, frame: WidthFrame, rows: SolvedRow[], cost }`
- `SolvedRow { lane, height, boxes: [{ block, col, span, fontSize? }], cost }`
- `RowChoice { lane, spans, height, cost }`

`layoutAt` covers only `w`, so the verifier also reports `coverage.width` for every other width by design;
`solve` covers every width.

## 4. Performance

A 1,000-block random page (up to 200 words per paragraph), Apple M4 Max, Node 26.0.0
(`packages/layout/test/performance.test.ts`).

One width, after the solver is created (session 2 figures; `RowTable` in session 3 brought every width to
about 2 to 3 ms):

| Width | Session 2 | Session 3 | Rows |
| --- | --- | --- | --- |
| 320 (4 columns) | 3 to 7 ms | about 2.5 ms | 966 |
| 918 (8 columns) | 11 to 16 ms | about 2.5 ms | 816 to 837 |
| 1440, 2560 (12 columns) | 21 to 27 ms | about 2.5 ms | 760 to 769 |

The whole layout, `solve(page)`, every width from 320 to 2560: **2.2 to 2.6 s** per preset when run alone
(4.4 to 5 s inside the parallel vitest run). It searches 1,224 to 1,319 of the 2,241 widths (section 5) and
writes 999 to 1,196 pieces, 83 to 99 MB of canonical JSON. The independent verifier takes about 5.5 s on it.

## 5. Pieces across widths (session 3)

`solve(page)` returns, at every integer width, exactly the rows `createSolver(page).at(w)` chooses (structure
and heights), merged into canonical pieces (SPEC 5.2). It does not approximate the per-width optimum; it
reuses it.

**Method.** For `w` from 320 to 2560 in order:

1. Build the frame at `w` and its *search key* (`searchKey`, `frame.ts`): the column count, every column edge
   relative to `x0`, the comfort width `max(160, floor(C / 4))` and `floorTo(cap(w), b)`.
2. If the key equals the previous width's, reuse that width's rows; otherwise run the search (`searchRows`,
   the same function `at` runs).
3. If the frame and the rows' structure (row count, lanes, each box's block, column, span and font size) equal
   the current piece's, extend the piece to `w` and add a height step to each row whose height changed;
   otherwise open a new piece at `w`.

**Why it is exact.**

- Searched widths: step 2 calls the code `at(w)` calls, on the same prepared blocks, so the rows are equal.
- Reused widths: the search reads the frame only through the tier, box widths `R(c + s - 1) - L(c)` (in
  which `x0` cancels), the comfort width (image comfort cost) and the cap. The cap enters only as an upper
  bound on an image's height that is then snapped down to the baseline, and
  `floorTo(min(a, cap), b) = min(floorTo(a, b), floorTo(cap, b))`; when `lo > cap` the row is infeasible
  whichever way it is detected. So two widths with equal keys have equal fits, costs and rows. (`frame.w`
  appears only in the message of an error a valid page never raises.)
- Assembly is lossless: a piece's structure is the rows' structure at each of its widths, and a row's height
  at `w` is its last step at or before `w` (SPEC 5); `evaluateLayout` reads it back.

Below the content-width cap every width has a distinct key (column edges move with `w`); above it only
`floorTo(cap, b)` changes, so the 993 to 1,185 widths at the cap need 71 to 168 searches. Costs (crop, comfort, measure) move
at almost every pixel, so intervals of constant cost would be about one pixel long; per-width search with exact
reuse was simpler and faster than tracking cost events.

**Canonical form.** Pieces are built in width order with no gaps. A new piece opens only when the frame or the
structure differs from the previous width's, so adjacent pieces can never be joined (pieces in different tiers
differ in `frame`). A step is added only when a height changes, so no two consecutive steps repeat a height.
Keys are built in SPEC 5.2 order, so `JSON.stringify(solve(page)) === serializeLayout(solve(page))`.

**Tests** (`test/solve.test.ts`): every width 320 to 2560 against `at(w)` on 12- and 40-block pages in all six
presets and on the verifier fixture; 300-block pages at every piece edge and height step (and neighbours) plus
every 17th width; the verifier on whole layouts (fixture, two 120-block pages per preset, and a 1,000-block page
in the performance test) with no violations; canonical form, round trip and determinism.

## 6. Known limits

- Weights are heuristic; they are tuned so the hand-checked optima hold, not derived from a model of taste.
- At 4 columns there is one distinct lane, so narrow screens are close to one block per row.
- Portrait images need a large crop tolerance (SPEC 2.4) and usually take the text lane alone.
- At `w = 918` (golden, augmented fourth) an image alone in the text lane has 1 px of room under the cap.
- `layout/1` pieces are page-wide: a structure change anywhere on the page opens a new piece that repeats
  every row. A 1,000-block page has about 1,000 pieces and 83 to 99 MB of JSON. Headings are hard breaks, so
  sections between headings are independent; per-section pieces would make the output roughly a section's
  size per change, but that is a format change (SPEC 5).
