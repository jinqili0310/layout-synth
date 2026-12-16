# Layout synthesizer: row cost, search, row instances and edits (sessions 2 to 4)

This document defines how `@layout-synth/layout` chooses rows at one viewport width. `SPEC.md` is the
contract (what a valid layout is); this is the policy (which valid layout is preferred). The source is
`packages/layout/src/cost.ts` (weights and terms), `fit.ts` (one block in one box), `row.ts` (one row),
`search.ts` (the dynamic programme at one width), `keyed.ts` (the same programme for every search key over
the whole page, section 5), `instances.ts` (row instances, section 5), `edit.ts` (incremental edits,
section 6) and `solver.ts` (the API). The fuzz run is `packages/layout/scripts/fuzz/` (section 7).

Every cost is a non-negative integer. Totals stay far below 2^53, so arithmetic is exact, and the
tie-break below alone decides between layouts of equal cost. The layout is therefore a pure function of
the page and the width, which sessions 3 and 4 rely on.

## 1. A row

A row is a run of 1 to 4 consecutive blocks none of which stands alone (SPEC 3.3: headings, menu bars, footers) (`MAX_ROW_BOXES`), a lane, and a composition of the
lane's columns into one span per block (left to right, in page order). Its boxes sit on consecutive columns
from the lane's first column, so the row fills its lane by construction (`fill.lane`, `overlap`,
`align.column`). At 8 and 12 columns a row of two boxes may instead be a *ratio row* (SPEC 3.6): `split = k`
in `{1, -1, 2, -2}`, its boxes divided at the lane's guide for `r^|k|`, with nominal spans for the span hint.
A heading always has a row of its own: the `full` lane, one box, height
`lines * lineHeight`, cost 0. A menu bar or footer, and a divider or moving banner without a `span`, also has a
row of its own in the `full` lane, one box; its
height and cost are those of any one-box row in that lane (its cheapest feasible height).

### 1.1 Feasibility

For a box of width `W` (SPEC 5.1) each block allows an interval of row heights:

| Block | Allowed `H` | Infeasible when |
| --- | --- | --- |
| text | `need` to `need + lineHeight`, `need = lines * lineHeight` (SPEC 4) | a word overflows the measure; `W` outside `[minWidth, maxWidth]` |
| image | `ceil(100 ad W / ((100 + t) an))` to `min(floor(100 ad W / ((100 - t) an)), cap(w))` | the interval is empty; `W` outside `[minWidth, maxWidth]` |
| composite | `need` to `need + textLineHeight`, `need` the sum of its parts (SPEC 2.5) | a part overflows |

The row's interval is the intersection, narrowed to multiples of the baseline `b`:
`[ceilTo(lo, b), floorTo(hi, b)]`. If it is empty the row does not exist. Two more rules remove a row
whatever its height: at 8 and 12 columns, adjacent box widths that are not a power of `r` within 2%
(`ratio.siblings`; equal spans pass unless a 1 px rounding difference exceeds 2% of a box under 50 px), and
boxes whose first baselines differ (`align.firstBaseline`, SPEC 2.5). A feasible row therefore passes
`align.baseline`, `clip.text`, `clip.word`, `dead.slack`, `clip.crop`, `clip.width`, `cap.image`,
`ratio.siblings` and `align.firstBaseline`.

An image that bleeds (SPEC 2.8, 5.1) takes its interval from its drawn width `W' = W + m * sides`, where `sides`
counts the first box of a full-lane row and the last box of one in a tier of 8 or more columns; its comfort cost
still uses `W`.

**Centred rows (SPEC 2.8).** When the interval above is empty, or first baselines differ, and the row is
centrable under the page's `composition` in a tier of 8 or more columns, the row is evaluated once more as a
centred row: `lo` is the largest box `lo`; `hi` is the least image `hi` when the row has an image, and otherwise
the largest text or composite `hi` (`need + lineHeight`), so the tallest content ends within a line of the
bottom (`dead.centre`). Text and composite `hi` do not bound a centred row. The same height cost applies (slack
is still measured from each box's own `need`), so a centred row pays for the space around its shorter content.
Because a row is centred only when it cannot be top-aligned, `align.needless` holds by construction.

### 1.2 Height

Within the interval the row takes the height with the least *height cost* (slack plus crop, below). That
cost is piecewise linear in `H` and concave between breakpoints (each image's uncropped height
`ad * W / an`, plus its caption's height `c`), so only these candidates are tried: both ends, and for each image the multiples of `b` just
below and above its uncropped height. Candidates are tried from the smallest; a later one must be strictly
cheaper to win, so ties go to the shorter row.

### 1.3 Cost terms

| Term | Weight (`WEIGHTS`) | Value | Why |
| --- | --- | --- | --- |
| row | 1000 | per row | Rows are not split needlessly; pairing must earn its keep. |
| lane | 150 | per step beyond `text` (wide 150, full 300) | Content stays in the reading lane unless a wider lane pays for itself. |
| text pair | 2500 | per text box beyond the first in a row | Paragraphs read best stacked; side by side only when the measure is far off. |
| harmony | 1 | for each pair of adjacent spans `a, b` of a row on columns: `min(floor(1000 \|a - b\| / min), floor(1000 \|max q - min p\| / (min q)))` with `p:q` the preset's `split`; 0 for a ratio row | Spans prefer 1:1 or the heuristic's ratio (golden 8:5, perfect fourth 4:3, ...). |
| ratio | 300 | per pair of adjacent boxes in a row on columns, at 8 or 12 columns; 0 for a ratio row | Rows that share their width visibly use the heuristic's ratio (`r^k : 1`) when the content allows; 1:1 stays legal. |
| measure | 2 | `d^2`, `d` = characters per line outside `[45, 75]` (`MEASURE_RANGE`), for text of 2 or more lines | Comfortable line length. Characters per line = `floor((W - 1) * 2048 * chars / (size * units))`. |
| image comfort | 1/4 | `floor(s^2 / 4)`, `s` = shortfall of `W` below `max(160, floor(contentWidth / 4))` | Images are not squeezed into slivers. |
| slack | 4 | per px of `H - need` in each text box | Text boxes end close to their last line. |
| crop | 2 | per per-mille of image area cut: `floor(1000 \|an P - ad W\| / max(an P, ad W))`, `P = H - c` the picture's height under a caption of height `c` (SPEC 3.4) | Images keep as much of themselves as possible. |
| beside | 3000 | per row whose first block has `beside: true`, at 8 or 12 columns (SPEC 2.6) | The author asked for this block to share a row. |
| span | 600 | per column between a box's span and its block's preferred span, at 8 or 12 columns (SPEC 2.6); with no `span` of its own, a card or price prefers 4 twelfths and a big number 3 (SPEC 3.7) | The author asked for a width (set by resizing in the editor), or the kind has a default share. |

A page's `variant` (SPEC 2.6) picks the row and lane weights from `PROFILES` in `cost.ts`; variant 0 is the
table above, and the others give "try another layout" distinct, still optimal, alternatives:

| Variant | row | lane text / wide / full |
| --- | --- | --- |
| 0 | 1000 | 0 / 150 / 300 |
| 1 | 1000 | 150 / 0 / 150 (wide first) |
| 2 | 3000 | 0 / 150 / 300 (more blocks side by side) |
| 3 | 3000 | 300 / 150 / 0 (full first, side by side) |

A block's own `variant` (SPEC 2.6) overrides the page's for the rows that block starts: such a row's row and lane
weights come from its first block's profile. The editor's "try another" for one section sets it on every block
of the section, so only rows starting in that section change their weights.

Hint costs depend only on a row's own blocks and spans, like every other term, so the search's bounds, its
width keys (2) and incremental edits (6) are unchanged; the beside cost at the first row of a run is the same
for every candidate and so changes no choice there.

Composite blocks (SPEC 2.5) pay the image comfort cost (they are not squeezed into slivers either), the
measure cost of their longest `lines` part (most characters; its measure is `W - inset * size`), and slack
like text. They do not count as text boxes for text pair, so a card or a price can sit beside a paragraph.

Weights are hand-tuned against the hand-checked cases in `packages/layout/test/search.test.ts` (for
example, at 1440 px a lone paragraph runs 87 characters a line in the text lane, which costs 288; text pair
is set so two such paragraphs still stack rather than sit in two 57-character columns).

## 2. Search

Blocks that stand alone are hard breaks: the page splits into runs of the other blocks, and each run is solved
alone.
For a run of `n` blocks:

```
best[0] = 0
best[i] = min over k = 1 .. min(4, i) of best[i - k] + rowCost(blocks i - k .. i - 1)
rowCost  = min over lanes, then over compositions of the lane's columns into k spans
```

For `k = 1` at 8 or 12 columns the lanes are only those `default.lane` allows (SPEC 3.7): a block with no `span`
of its own takes its kind's default lane, or `text` for an image that cannot fit the `wide` lane alone.

The cost of a layout is the sum of its rows' costs (headings cost 0; another block that stands alone costs its forced row).

**Tie-break (fixed).** Every minimum keeps the first candidate and replaces it only with a strictly cheaper
one, in this order:

1. `k` ascending (the shorter last row wins; applied recursively from the end of the run).
2. Lanes `text`, `wide`, `full`; a lane whose columns repeat an earlier lane is skipped (at 4 columns all
   three lanes are the same columns, so only `text` is used).
3. Compositions in lexicographic order of spans (`[1,5]` before `[2,4]`), then, for two boxes at 8 or 12
   columns, ratio rows with `split` 1, -1, 2, -2.
4. Heights ascending (1.2).

**Evaluation.** `RowTable` (`row.ts`) evaluates rows for the search at one width: each block's fit in each
(column, span) is computed once per width (and in each ratio row's two widths), and the row, lane, harmony
and ratio costs of every composition come from a per-tier table, so a placement whose static cost already reaches the bound is skipped with one comparison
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
import { createSolver, solve, evaluateLayout, solveAt, layoutAt, serializeLayout } from '@layout-synth/layout';

const solver = createSolver(page);   // validates (SPEC 2.4) and measures text once; throws layout.invalid-page
solver.page;                         // the current page (a new object after each edit; inputs are never changed)
solver.at(w);                        // WidthSolution, throws layout.invalid-width outside 320..2560
solver.layout();                     // layout/2, every width 320..2560, canonical (section 5)
solver.rowAt(w, start, end, { lane, spans });  // RowChoice | undefined: one row, for costing and tests

// Edits (section 6). Each returns { layout, diff } and equals solve() of the edited page byte for byte.
solver.splice(index, deleteCount, blocks);
solver.insert(index, block);         // splice(index, 0, [block])
solver.delete(index);                // splice(index, 1, [])
solver.update(index, block);         // splice(index, 1, [block]); the block may keep its id
solver.move(from, to);               // the block at `from` ends up at `to`: a delete, then an insert

solve(page);                         // createSolver(page).layout()
evaluateLayout(layout, w);           // { frame, rows: [{ lane, height, boxes }] }: the rows at w, heights resolved

solveAt(page, w);                    // createSolver(page).at(w)
layoutAt(page, w);                   // layout/2 covering only [w, w]
serializeLayout(layout);             // canonical JSON (SPEC 5.2 key order, no whitespace)
```

- `WidthSolution { w, frame: WidthFrame, rows: SolvedRow[], cost }`
- `SolvedRow { lane, height, boxes: [{ block, col, span, fontSize? }], cost }`
- `RowChoice { lane, spans, height, cost }`
- `EditResult { layout, diff: LayoutDiff[] }`, `LayoutDiff { index, deleteCount, rows }`: applying
  `rows.splice(index, deleteCount, ...rows)` for each diff in order to the previous layout's `rows` gives the
  new layout's `rows` (frames never change). An edit returns one diff, `move` two.
- Edits validate like `createSolver`: a range outside the page throws `layout.invalid-edit`; an invalid block,
  a duplicate id or more than `maxBlocks` blocks throws `layout.invalid-page`. A failed edit changes nothing.

`layoutAt` covers only `w`, so the verifier also reports `coverage.width` and `coverage.blocks` for every other
width by design; `solve` covers every width.

## 4. Performance

A 1,000-block random page (up to 200 words per paragraph), Apple M4 Max, Node 26.0.0
(`packages/layout/test/performance.test.ts`; fuzz-run figures are in section 7).

One width, after the solver is created: about 2 to 3 ms at any width (session 3's `RowTable`; session 2 took
3 to 27 ms).

The whole layout, `solve(page)`, every width from 320 to 2560: **3.0 to 3.8 s** per preset (session 3's
per-width version measured 2.2 to 2.6 s on a less loaded machine; profiling shows the page-wide search of
section 5 costs the same per key as `searchRows`). It searches 1,224 to 1,319 distinct keys and writes 10,600 to
13,600 row instances, **1.7 to 2.1 MB** of canonical JSON, against 83 to 99 MB for session 3's `layout/1`. The
independent verifier checks it in **about 1 s** (5.5 s on `layout/1`).

Edits on a 990-block page (`test/edit.test.ts`): **median 16 to 19 ms, slowest about 60 ms** for a random
insert, delete, update, move or small splice, with or without headings; a move from block 10 to block 900 takes
60 to 75 ms.

## 5. Row instances across widths (sessions 3 and 4)

`solve(page)` returns, at every integer width, exactly the rows `createSolver(page).at(w)` chooses (structure
and heights), as canonical row instances (SPEC 5). It does not approximate the per-width optimum; it
reuses it.

**Search keys.** For each width, build the frame and its *search key* (`searchKey`, `frame.ts`): the column
count, every column edge relative to `x0`, the comfort width `max(160, floor(C / 4))` and `floorTo(cap(w), b)`,
prefixed by the tier. Widths with equal keys have equal rows, so each distinct key is searched once
(`buildKeyTable`, `keyed.ts`). The tier is in the key so that a run of widths never crosses a tier.

**Why equal keys give equal rows.** The search reads the frame only through the tier, box widths
`R(c + s - 1) - L(c)` (in which `x0` cancels; a ratio row's widths are functions of its lane's width and the
tier's gutter), the comfort width (image comfort cost) and the cap. The cap
enters only as an upper bound on an image's height that is then snapped down to the baseline, and
`floorTo(min(a, cap), b) = min(floorTo(a, b), floorTo(cap, b))`; when `lo > cap` the row is infeasible
whichever way it is detected. So two widths with equal keys have equal fits, costs and rows. Below the
content-width cap every width has a distinct key (column edges move with `w`); above it only `floorTo(cap, b)`
changes, so the 993 to 1,185 widths at the cap need 71 to 168 searches. Costs (crop, comfort, measure) move at
almost every pixel, so intervals of constant cost would be about one pixel long; per-key search with exact reuse
was simpler and faster than tracking cost events.

**One programme per key over the whole page.** `step` (`keyed.ts`) runs the recurrence of section 2 across the
whole page instead of per run: `best[i]` is the least cost of blocks `0..i-1`, the row of a block that stands
alone is forced (`best[i] = best[i - 1] + its cost`), and no row of more than one box crosses one. Within a run every value is the
per-run value plus one integer (the cost of everything before the run), and the bound, every comparison and
the tie-break use differences only, so the choices are those of `searchRows`; `search.test.ts` and
`solve.test.ts` check it against `at(w)`. The state per key (`best`, the chosen row ending at each node, its
height, lane and spans, and which nodes are on the chosen path) is kept for edits.

**Instances.** For each block index, `buildGroups` (`instances.ts`) walks the width runs in order and collects
the chosen rows that start at that block. A row extends the previous instance of the group when it is adjacent
in width and has the same block count, lane, split and spans, and either the same tier or equal boxes; it adds a height
step only when its height changes. The layout's `rows` are the groups concatenated in block order, which is the
SPEC 5.2 order, and `frames` are the tiers' width ranges.

**Canonical form.** Instances in a group are built in width order and only ever extended by an adjacent row of
equal boxes, so no two instances can be joined; a height step is added only when the height changes. Keys are
built in SPEC 5.2 order, so `JSON.stringify(solve(page)) === serializeLayout(solve(page))`. `evaluateLayout`
reads the rows at `w` back (the instances whose interval contains `w`, heights at their last step at or before
`w`).

**Tests** (`test/solve.test.ts`): every width 320 to 2560 against `at(w)` on 12- and 40-block pages in all six
presets and on the verifier fixture; 300-block pages at every instance edge and height step (and neighbours)
plus every 17th width; the verifier on whole layouts (fixture, two 120-block pages per preset, and a 1,000-block
page in the performance test) with no violations; canonical form, round trip and determinism.

## 6. Incremental edits (session 4)

An edit replaces blocks `p..p+d-1` of the old page with `m` new blocks (`o = m - d`). Nodes `0..p` (prefixes of
unchanged blocks) keep their values. For each key, `resolveKey` (`edit.ts`) resumes the programme at node `p`
and stops at the first node `i >= p + m` where everything later rows read equals the old state shifted:

- Every node a later row can start from (`D(i)`: `i` and the up to three nodes before it not separated from it
  by a block that stands alone) is at or after `p + m`, so it is a prefix of unchanged blocks, and its value is the old value at
  `j - o` plus one constant `c`.
- The scan of `D(i)` must stay inside the unchanged blocks after the edit. A heading before the edit, or the
  start of the page, may end the new scan where the old page's scan would continue into blocks the edit
  replaced; then the old choices could start a row inside the edit, so the search does not stop there.

Costs are integers and the tie-break compares differences only, so from `i` on every choice is the old one and
every value the old value plus `c`; the old tail is copied, shifted by `o`. Without such a node the search runs
to the end of the page. Headings are hard breaks, so the search usually stops within a few blocks of the next
heading or sooner.

**Which rows changed.** The new path is the old one below `x` (the first node at or below `p` where the new
path meets the old) and above `q` (the first node of the old path at or below the stopping node, shifted), and
new between them. Only the instance groups of blocks `x..q-1` are rebuilt, over all keys; every other group is
reused, shifted by `o` after the edit. Since groups are concatenated in block order, the change in `rows` is one
contiguous splice, which is the edit's `diff`. `move` is a delete and an insert, so a long move re-solves only
near its two ends.

**Exactness.** The result is byte-identical to a full solve of the edited page, so an edit followed by its undo
gives back the identical layout. Tests (`test/edit.test.ts`): random sequences of inserts, deletes, updates,
moves and splices on pages with no, some and many headings, each compared with `solve()` and with the previous
rows plus the diff; edits at the ends of small pages and next to headings (the cases where an early stop would
be wrong); insert-then-delete, delete-then-insert, update-and-restore and move-and-back; errors leave the solver
unchanged; timing on a 990-block page. The fuzz run (section 7) repeats the identity checks at full size.

**Memory.** The kept state is 16 bytes per block per key: about 21 MB for a 1,000-block page with 1,300
keys. The first edit (or `layout()`) runs the full solve.

## 7. Fuzz run (session 4)

`yarn layout:fuzz --seed N --pages N --max-blocks N --out file.md` generates seeded random pages
(`scripts/fuzz/pages.ts`) over the input space SPEC 2.4 allows: 0 to 1,000 blocks (every fourth page 950 or
more, every eighth exactly 1,000), heading share 0 to 0.3, image share 0.05 to 0.6, text from one word to 5,000
characters, headings at levels 1 to 3, images across the aspect range with crop tolerances from the smallest
that allows a square crop to the largest, optional min and max widths, and all six presets. Each page is solved
and passed, as the solver's objects, to the independent verifier, which checks every width from 320 to 2560
and the device table's image cap. Each page then gets three edits each followed by its undo (compared byte for
byte with the original) and one update compared with a full solve. The script exits 1 on any violation or
failure. `test/fuzz.test.ts` runs a small version.

Since stage 2 of the builder a page also mixes the composite kinds of SPEC 2.5 (`scripts/fuzz/composites.ts`):
each page draws a composite share of 0, 0.1, 0.25 or 0.5, and every composite kind's fields are drawn across
the limits SPEC 2.5 allows.

Since stage 7 about a third of the pages also have section styles (`styledBlocks`, from a seeded stream of its
own so the other draws are unchanged): each section, split at headings, takes one of the styles that suit it
half the time (`packages/layout/src/styles.ts`; the editor's "Try another layout" offers the same styles). A
style only rewrites the section's `span` and `beside` hints and its order, so the styled pages go through the
same solve, verify and edit checks. The run in `FUZZ-REPORT.md` includes them: 100 pages, 0 violations, 0
failures.

Forms now draw typed fields, sections and show-when conditions, including chains, from `composites.ts`. Each
form with conditions is laid out in every visibility state as an update (SPEC 2.5, Forms) while the page's
other forms are all shown. The page is checked again at every width, then the form is restored and compared
byte for byte. Past the 4096-combination bound, the fallback states are checked instead. The run now in
`FUZZ-REPORT.md` includes them:
- 2,983 form states beyond all shown;
- 18 pages with a form past the bound;
- 0 violations;
- 0 failures in 1,043 identity checks.

It took 92 minutes, because the e2e suites shared the machine.

The full run, seed 1, 100 pages, is in `FUZZ-REPORT.md`: 65,541 blocks (6,285 headings, 21,671 images,
13,523 composites; 8 to 1,000 per page; 31 pages with 950 or more, 14 with exactly 1,000; 30 pages without
headings; all six presets), 224,100 widths checked, **zero violations** (including `ratio.split`,
`ratio.siblings` and `align.firstBaseline`), **zero failures** in 300 edit-and-undo checks and 100
edit-against-full-solve checks. Full solve: median 3.06 s, p95 7.5 s, slowest 9.9 s; verifier: median 0.35 s,
slowest 0.58 s; single edit: median 26.8 ms, p95 62 ms, slowest 228 ms (700 edits). The ratio rows of 3.6
roughly double the solve time (each two-box row at 8 or more columns is also tried at four splits); the run
shared the machine with the e2e suites. The largest layout is 2.34 MB. The run takes about 12 minutes.

## 8. Known limits

- Weights are heuristic; they are tuned so the hand-checked optima hold, not derived from a model of taste.
- At 4 columns there is one distinct lane, so narrow screens are close to one block per row.
- Portrait images need a large crop tolerance (SPEC 2.4) and usually take the text lane alone.
- At `w = 918` (golden, augmented fourth) an image alone in the text lane has 1 px of room under the cap.
- A full solve of a 1,000-block page takes 4 to 10 s, so an editor should solve once when it opens a page
  (off the main thread) and use edits afterwards.
- An edit's cost depends on how far its effect travels before the search meets the old state again. In a long
  section without headings this is usually a few blocks, but it is not bounded by anything except the page;
  the slowest of the fuzz run's 700 edits took 228 ms.
- The kept edit state is about 21 MB for a 1,000-block page.
