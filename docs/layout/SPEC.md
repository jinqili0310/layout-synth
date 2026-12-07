# Layout synthesizer: specification

Status: version 2 (session 4 of 5 replaced the output format of section 5, `layout/1`, with `layout/2`; see
section 10). Version 1 was written in session 1. This is the contract that the solver (`packages/layout`), the
verifier (`packages/layout-verify`) and the editor (`apps/editor`) are built against. Two people implementing
it independently must produce identical numbers; where this text and a data file disagree, the data file wins
and this text has a bug.

Files that are part of the contract:

| File | What it is |
| --- | --- |
| `docs/layout/SPEC.md` | This document. |
| `docs/layout/schema/page.schema.json` | Shape of the page input (section 2). |
| `docs/layout/schema/layout.schema.json` | Shape of the layout output (section 5). |
| `docs/layout/schema/report.schema.json` | Shape of the verifier's report (section 9). |
| `docs/layout/data/presets.json` | Normative frame tables per heuristic (section 3). |
| `docs/layout/data/devices.json` | Device table for the image height cap (section 7). |
| `docs/layout/data/limits.json` | Input limits (section 2.4). |
| `docs/layout/data/font-metrics.json` | Advance widths of the bundled font (section 4). |
| `docs/layout/data/fonts/` | The bundled font file and its licence (SIL OFL 1.1). |

`scripts/layout/build-data.ts` regenerates `presets.json` and `font-metrics.json` (`yarn layout:data`). It
documents how the numbers were chosen; the JSON it writes is what counts.

## 1. Conventions

- All lengths are integer CSS pixels. All arithmetic in this spec is exact integer arithmetic; where a ratio
  appears it is a pair of integers `[num, den]` and inequalities are cross-multiplied. No floating point is
  needed anywhere to verify a layout.
- `floor(a / b)` and `ceil(a / b)` are on exact rationals (for positive `b`). `ceilTo(x, u) = u * ceil(x / u)`.
- A viewport width `w` is an integer in `[320, 2560]` (`limits.json` `widths`). Layout depends on `w` only.
- Intervals of widths `[a, b]` are inclusive at both ends.
- Columns, rows, boxes and steps are indexed from 0.

## 2. Page input

A page (`page.schema.json`, `"format": "layout-page/1"`) is a heuristic and an ordered list of blocks.

### 2.1 Heuristic

`{"kind": "golden"}` or `{"kind": "modular", "ratio": R}` with `R` one of `minor-third`, `major-third`,
`perfect-fourth`, `augmented-fourth`, `perfect-fifth`. The **preset key** is `golden` for the first form and
`R` for the second. It selects one entry of `presets.json`.

### 2.2 Blocks

Every block has an `id` (unique within the page) and a `kind`:

| Kind | Fields | Meaning |
| --- | --- | --- |
| `text` | `text`, optional `minWidth`, `maxWidth` | A paragraph. |
| `heading` | `level` (1 to 3), `text` | A heading. Headings have no width bounds: they always take the full lane. |
| `image` | `src`, optional `alt`, `aspect` `[an, ad]`, optional `cropTolerance`, `minWidth`, `maxWidth` | An image with intrinsic aspect `an / ad` (width / height). |

Defaults: `minWidth` = 0, `maxWidth` = unbounded, `cropTolerance` = 15 (percent).

`text` is a sequence of words separated by single spaces (U+0020), with no leading or trailing space. A word
is a non-empty run of supported characters: U+0021 to U+007E and U+00A1 to U+00FF except U+00AD. Line breaks,
tabs, non-breaking spaces and soft hyphens are not allowed; the editor (session 5) normalises input to this
form.

### 2.3 Order

The blocks' array order is the reading order. Every layout places every block exactly once, in this order
(section 6, `coverage.blocks`).

### 2.4 Input limits

A page is **valid** when it satisfies `page.schema.json` and all of the following. The solver rejects an
invalid page with a message naming the block and the rule; the verifier reports `input.schema` or
`input.limit` and checks nothing else.

| Rule | Limit (`limits.json`) |
| --- | --- |
| Number of blocks | at most 1000 |
| Block ids | unique; `^[A-Za-z0-9_-]{1,64}$` |
| Text length | at most 5000 characters (text), 200 (heading) |
| Word width, text | `advance(word) <= 14 * unitsPerEm` (14 em; 224 px at 16 px) |
| Word width, heading | `2 * advance(word) <= 15 * unitsPerEm` (7.5 em) |
| Image aspect terms | `an`, `ad` integers in `[1, 10000]` |
| Image aspect range | `2/3 <= an/ad <= 4`, i.e. `3 * an >= 2 * ad` and `an <= 4 * ad` |
| Crop tolerance `t` | integer percent in `[10, 50]` |
| Croppable to square or wider | `an * (100 + t) >= 100 * ad` |
| `minWidth` | integer in `[0, 224]` |
| `maxWidth` | integer `>= 720` (or absent) |

`advance(word)` is defined in section 4. The last image rule means a portrait image is accepted only when its
crop tolerance lets it be shown in a square box (a 3:4 photo needs `t >= 34`). Section 8 shows why each limit
is needed.

## 3. Frame

The frame is everything that depends only on the preset and `w`. All values come from `presets.json`
(`presets[key]`). Each preset has:

- `baseline` `b`: the vertical grid unit (4 or 8).
- `maxContentWidth` `Cmax`.
- `typeScale`: five font sizes; `typeScale[0]` = 16 is body text.
- `spacingScale`: the allowed gaps and margins, every member a multiple of `b`.
- `split`: the preferred two-way span ratio (for the cost function, session 2). Not checked by the verifier.
- `tiers`: three entries, one per column count, each with `columns` `n`, the width range `[minWidth, maxWidth]`
  it applies to, `margin`, `gutter`, `rowGap`, `sectionGap`, `textSize`, `textLineHeight`, `headingSizes`
  (index `level - 1`), `headingLineHeights` (same index) and `lanes`.

### 3.1 Tier

The tier at `w` is the tier whose `[minWidth, maxWidth]` contains `w`: 4 columns for 320 to 559, 8 columns for
560 to 1023, 12 columns for 1024 to 2560 (the same in every preset). Write `n`, `m` (margin), `g` (gutter) for
its values.

### 3.2 Content width and columns

```
C(w)  = min(w - 2*m, Cmax)            content width
x0(w) = floor((w - C) / 2)            left edge of column 0
A(w)  = C - (n - 1) * g               width shared by the n columns
L(i)  = x0 + i*g + floor(i * A / n)        left edge of column i
R(i)  = x0 + i*g + floor((i + 1) * A / n)  right edge of column i (exclusive)
```

`R(i) + g = L(i + 1)` for every `i`, so boxes on adjacent spans are separated by exactly one gutter. The space
left and right of the content (`x0` and `w - x0 - C`) is margin, not dead space.

### 3.3 Lanes

A lane is a centred, contiguous range of columns `[first, last]` (`tiers[].lanes`):

| Columns | `text` | `wide` | `full` |
| --- | --- | --- | --- |
| 4 | 0 to 3 | 0 to 3 | 0 to 3 |
| 8 | 2 to 5 | 1 to 6 | 0 to 7 |
| 12 | 3 to 8 | 2 to 9 | 0 to 11 |

Every row is in exactly one lane and fills it (section 6, `fill.lane`). Space beside a narrower lane is margin.

### 3.4 Type, line heights and gaps

- A text box's font size is `textSize` (16) and its line height `textLineHeight`.
- A heading of level `l` has font size `headingSizes[l-1]` and line height `headingLineHeights[l-1]`.
- Rows are separated vertically by `rowGap`, except that a row whose first box is a heading is preceded by
  `sectionGap` (the first row of a page has no gap above it).

### 3.5 How the tables were derived (informative)

With `r` the preset ratio and `roundHalfUp(x) = floor(x + 1/2)`:

- `b = 4` if `r < 1.4`, else 8. `Cmax = 1280` if `r < 1.4`, else 1440 (larger ratios have larger headings).
- `typeScale[k] = roundHalfUp(16 * r^k)`, `k = 0..4`.
- `spacingScale` = distinct values of `b * max(1, roundHalfUp(8 * r^k / b))` for `k = 0, 1, ...` until a value
  reaches 128.
- `margin` = smallest spacing member `>=` 16, 32, 48 (4, 8, 12 columns). `gutter` = largest member `<=` 16,
  24, 32. `rowGap` = largest member `<=` 24. `sectionGap` = smallest member `>=` 48.
- Heading cap per tier: 36, 48, 72 px. `headingSizes[l-1] = typeScale[k]` for the largest `k <= 4 - l`,
  `k >= 1`, with `typeScale[k] <=` cap; `typeScale[1]` if none.
- `textLineHeight = ceilTo(3 * 16 / 2, b)`; `headingLineHeights[i] = ceilTo(6 * headingSizes[i] / 5, b)`.

Margins round up, not down, because the image height cap on landscape phones (section 8) needs the
8-column text lane to be at most about 424 px wide.

## 4. Text measurement

### 4.1 Font

One font: Inter, weight 400, upright, the file `docs/layout/data/fonts/inter-latin-400-normal.woff` (from
`@fontsource/inter`, SIL Open Font License 1.1, which permits bundling and redistribution with the licence
file). `font-metrics.json` holds `unitsPerEm` (`U`) and `advances`, a map from a decimal code point to its
horizontal advance in font units, for U+0020 and every supported character (section 2.2).

### 4.2 Advance

`advance(word)` = sum of `advances[cp]` over the word's code points. `space` = `advances[32]`. No kerning, no
ligatures, no letter or word spacing.

### 4.3 Line breaking

For a text or heading box of width `W` and font size `s`, the **measure** is `W - 1` (one pixel is kept free so
that sub-pixel rendering can never push a line past the box; see 4.4). A run of units `a` **fits** when
`a * s <= (W - 1) * U`.

Greedy first fit:

```
lines = 1; current = advance(word[0])
for each later word v:
    if (current + space + advance(v)) fits: current = current + space + advance(v)
    else: lines = lines + 1; current = advance(v)
```

A word **overflows** if `advance(word)` alone does not fit; it still occupies a line of its own. The text's
**height** is `lines * lineHeight`. Breaks happen only at spaces; there is no hyphenation and no breaking inside
a word.

### 4.4 What a renderer must do (for session 5)

Render text with the bundled font at size `s` and line height `lineHeight`, top-aligned in its box, width `W`,
no padding, and `font-kerning: none; font-variant-ligatures: none; font-feature-settings: "kern" 0, "liga" 0,
"calt" 0; letter-spacing: 0; word-spacing: 0; hyphens: manual`. To stop a browser breaking after hyphens or
other punctuation, wrap each word in an element with `white-space: nowrap`, or emit the lines computed by 4.3.
Because the model's measure is one pixel narrower than the box, a browser that breaks greedily at the same
opportunities puts at least as many words on each line, so it never needs more lines than the model and text
never runs out of its box. Session 5 confirms this against a real browser.

Session 5 result (`e2e/editor-text-parity.cjs`): with the browser breaking lines itself, no box needed more
lines than the model, but about 3% of boxes fit in fewer lines (a blank line at the bottom of the box), and
Chrome placed glyphs up to 0.02 px past the box edge because its line breaker rounds widths to 1/64 px. Right
padding below 1 px either kept the blank lines or let Firefox overflow. The editor therefore emits the lines
computed by 4.3 (`breakLines` in `@layout-synth/layout`), one block element per line with `white-space: nowrap`,
so line breaks equal the model by construction. On 14,183 boxes (171,993 lines, every tier, 13 widths) the
measured browser width of each line minus its model width was at most +0.015 px in Chromium, 0 in WebKit and
+0.323 px in Firefox (macOS), inside the 1 px the model reserves; no line was wider than its box.

## 5. Layout output

A layout (`layout.schema.json`, `"format": "layout/2"`) has two lists: **frames**, the tier values over
ranges of widths, and **rows**, a list of **row instances**. A row instance is one row (its lane and boxes,
fixed) together with the integer width interval `[from, to]` in which that row exists, and its height as a
step function over that interval. The rows at a width `w` are the instances whose interval contains `w`,
taken in array order; that is the top-to-bottom order.

```json
{
  "format": "layout/2",
  "frames": [
    { "from": 320, "to": 559, "frame": { "columns": 4, "margin": 16, "gutter": 16, "rowGap": 24, "sectionGap": 56, "baseline": 8 } },
    { "from": 560, "to": 1023, "frame": { "columns": 8, "margin": 32, "gutter": 24, "rowGap": 24, "sectionGap": 56, "baseline": 8 } }
  ],
  "rows": [
    { "from": 320, "to": 559, "lane": "full", "height": [[320, 32]], "boxes": [{ "block": "h", "col": 0, "span": 4, "fontSize": 26 }] },
    { "from": 560, "to": 1023, "lane": "full", "height": [[560, 56]], "boxes": [{ "block": "h", "col": 0, "span": 8, "fontSize": 42 }] },
    { "from": 320, "to": 1023, "lane": "text", "height": [[320, 200], [400, 240]], "boxes": [{ "block": "i", "col": 0, "span": 4 }] }
  ]
}
```

(The last instance is only an illustration of the shape: a real one cannot cross a tier boundary, because its
columns would leave the grid or its lane on one side.)

- `frames[].frame` repeats the tier values (section 3) so the verifier can check that the solver used the
  right ones.
- `boxes` are in left-to-right order (strictly increasing `col`). `col` is the absolute column index of the
  box's first column; `span` the number of columns.
- `fontSize` is present on text and heading boxes and absent on image boxes.
- `height` is a step function: `[[w0, h0], [w1, h1], ...]` with `w0 = from`, `w0 < w1 < ... <= to`. The row
  height at `w` is `hk` for the last `k` with `wk <= w`.
- The **first block** of an instance is its first box's `block`, and its **position** is that block's index in
  the page's `blocks`.

Why this shape: the size of a layout grows with the number of distinct rows across widths, not with the number
of structure changes times the number of rows (version 1 repeated every row of the page in every piece; a
1,000-block page needed about 90 MB). Rows name their blocks by id, never by index, and `y` is derived, not
stored, so an edit (session 4) changes only the instances of rows that actually change; inserting a block does
not renumber anything after it.

### 5.1 Geometry

At width `w`, with the frame of the `frames` entry covering `w` (section 3) and `rows(w)` the instances
covering `w` in array order, numbered `r = 0, 1, ...`:

```
box x      = L(col)
box width  = W = R(col + span - 1) - L(col)
row height = H_r(w)                          from the instance's step function
row top    y_0 = 0
           y_r = y_(r-1) + H_(r-1)(w) + gap_r     gap_r = sectionGap if row r's first box is a heading, else rowGap
box y      = y_r of its row;  box height = H_r(w)
```

Every box in a row has the same top and the same height. `y` is relative to the top of the laid-out content;
the page's own top and bottom padding are the renderer's.

### 5.2 Canonical form

So that equal layouts are equal byte for byte (an insert followed by a delete must return the identical
layout):

1. `frames` are sorted by `from`, and two adjacent entries never have identical `frame` values (so a solver
   writes exactly one entry per tier).
2. `rows` are sorted by the position of their first block, then by `from`: of two consecutive instances `A`
   and `B`, either `A`'s position is smaller, or the positions are equal and `A.to < B.from`.
3. Two instances with the same first block, where `A.to + 1 = B.from`, never have identical `lane` and
   `boxes` (`block`, `col`, `span`, `fontSize`): they would be one instance. Each instance is therefore a
   maximal interval in which its row exists unchanged.
4. Two consecutive steps of a step function never have the same height.
5. The JSON is written with keys in the order shown above, no insignificant whitespace and integers only.

Given the rows at every width, rules 1 to 4 determine the instances uniquely. The verifier checks rules 1 to 4
(`layout.format`); the solver's serialiser guarantees rule 5.

## 6. Invariants

The verifier evaluates a layout at every integer `w` from 320 to 2560. Each rule below has a stable code; a
violation is reported for a block (when one is responsible) and a maximal run of consecutive widths. Several
rules hold by construction of the format; they are listed so that it is clear nothing was forgotten.

### 6.1 Well-formedness (checked first; any failure stops verification)

| Code | Violation |
| --- | --- |
| `input.schema` | The page does not match `page.schema.json`. |
| `input.limit` | The page breaks a rule of section 2.4. |
| `layout.schema` | The layout does not match `layout.schema.json`. |
| `layout.format` | A step function does not start at its instance's `from`, is not strictly increasing, leaves the instance, or repeats a height; boxes are not in increasing `col`; `fontSize` is missing on a text or heading box or present on an image box; `frames` are not sorted by `from` or two adjacent entries have identical `frame` values; `rows` are not in the order of 5.2 rule 2 (an instance whose first block is not in the page is left out of this rule), or two instances should be one (rule 3). |

### 6.2 Coverage

| Code | Violation |
| --- | --- |
| `coverage.width` | A width in `[320, 2560]` is covered by no `frames` entry or by more than one, or a `frames` entry or a row instance reaches outside `[320, 2560]` or has `from > to`. Widths covered twice are evaluated with the first `frames` entry in array order. |
| `coverage.blocks` | At a width, the sequence of box `block`s of the rows at that width (rows top to bottom, boxes left to right) is not exactly the page's block ids in order: a block is missing (no instance covers it at that width), repeated (two instances do), unknown or out of order. Reported for the first mismatching block. |

### 6.3 Frame and snapping

| Code | Violation |
| --- | --- |
| `frame` | At `w`, the `frame` of the `frames` entry covering `w` differs from the tier at `w` (section 3.1) in any field. The structural and geometric rules below are not evaluated at such widths. |
| `snap.font` | A box's `fontSize` is not the size section 3.4 assigns its block (which is always a `typeScale` member). |

Gaps and margins are scale members by construction once `frame` holds: positions use only `margin`, `gutter`,
`rowGap` and `sectionGap` from the frame.

### 6.4 Structure (per row instance)

| Code | Violation |
| --- | --- |
| `align.column` | A box has `span < 1`, `col < 0` or `col + span > n`: one of its edges is not a column edge. The rest of the row is not checked. |
| `overlap` | Two boxes of a row share a column. (Rows cannot overlap each other: heights are at least 1 and gaps at least 0.) |
| `fill.lane` | The union of the row's box columns is not exactly the lane's columns: a box lies outside the lane or a lane column is uncovered. |
| `heading.row` | A heading box is not the only box of its row, or its row's lane is not `full`. |

Because boxes sit on column edges and adjacent spans are one gutter apart, a row that passes `fill.lane` and
`overlap` covers its lane exactly with spans and gutters.

### 6.5 Size and position (per width)

`W`, `H`, `lines` and `lineHeight` are those of sections 4 and 5.1.

| Code | Violation |
| --- | --- |
| `align.baseline` | `H mod b != 0` for a row, so its bottom (and the next row's top) is off the baseline grid. Row tops are `0` plus heights plus gaps, and gaps are multiples of `b`, so this is the only way a row top leaves the grid. |
| `clip.text` | A text or heading box has `lines * lineHeight > H`. |
| `clip.word` | A text or heading box contains a word that overflows its measure (4.3). |
| `dead.slack` | A text or heading box has `H - lines * lineHeight > lineHeight` (more than one empty line below its last line). |
| `clip.crop` | An image box's aspect `W / H` is outside `[A * (1 - t), A * (1 + t)]` with `A = an / ad`, `t` = tolerance / 100. Exactly: it passes when `(100 - t) * an * H <= 100 * ad * W <= (100 + t) * an * H`. |
| `clip.width` | A text or image box has `W < minWidth` or `W > maxWidth`. |
| `cap.image` | An image box has `H > cap(w)` (section 7). |

An image is drawn with `object-fit: cover` centred in its box, so it always covers its box; `clip.crop`
bounds how much of it is cut away. Text may be taller than any viewport; only images are capped.

## 7. Device table and the image height cap

`devices.json` lists popular viewports as an aspect `[aw, ah]` (width : height) and the widths `[lo, hi]` at
which that shape occurs. A device's height at `w` is `floor(w * ah / aw)`.

```
cap(w) = min over devices with lo <= w <= hi of floor(w * ah / aw)
```

| Device | Aspect | Widths |
| --- | --- | --- |
| Phone, portrait | 9:16 and 9:19.5 | 320 to 600 |
| Phone, landscape | 16:9 and 19.5:9 | 568 to 932 |
| Tablet, portrait | 3:4 | 600 to 1024 |
| Tablet, landscape | 4:3 | 1024 to 1366 |
| Laptop or monitor | 16:10 | 1280 to 1920 |
| Laptop or monitor | 16:9 | 1280 to 2560 |
| Ultrawide monitor | 21:9 (64:27) | 2560 |

The ranges together cover every width from 320 to 2560. The tightest caps are landscape phones: at 918 px a
19.5:9 phone is 423 px tall.

## 8. Feasibility

**Claim.** For every valid page and every preset there is a layout that passes every rule of section 6.

**Construction `L*`.** One `frames` entry per tier (`[320, 559]`, `[560, 1023]`, `[1024, 2560]`), with the
tier as `frame`. In each tier, each block gets a row instance of its own covering the tier: a heading in the `full` lane, a text or image block in the `text`
lane, one box spanning the whole lane, `fontSize` as in 3.4. Heights at each `w`: a text or heading box gets
`lines * lineHeight`; an image box gets `H = ceilTo(100 * ad * W / (an * (100 + t)), b)`. Steps are merged
where consecutive heights are equal.

**Proof, rule by rule.**

- `coverage.*`, `frame`, `snap.font`, `heading.row`, `fill.lane`, `overlap`, `align.column`, `layout.format`:
  by construction.
- `align.baseline`: every `lineHeight` in `presets.json` is a multiple of `b`, and image heights are rounded up
  to a multiple of `b`.
- `clip.text`, `dead.slack`: `H = lines * lineHeight` exactly.
- `clip.word`: the text lane is at least 228 px wide at every width in every preset (the minimum is the
  perfect-fifth preset at 560 px), so its measure is at least 227 px, and a text word is at most 14 em = 224 px.
  The full lane is at least 288 px; the largest heading in each tier is 36, 45 and 68 px, and the full lane at
  each tier's narrowest width is at least 288, 480 and 896 px, so a 7.5 em heading word (at most 270, 338 and
  510 px) fits every measure.
- `clip.width`: the text lane is between 228 and 708 px wide at every width in every preset, and limits require
  `minWidth <= 224` and `maxWidth >= 720`.
- `clip.crop`: `H` is at least the lower bound `100 * ad * W / (an * (100 + t))`. The band between that and the
  upper bound `100 * ad * W / (an * (100 - t))` has width `W * (ad / an) * 200 t / (10000 - t^2)`, smallest when
  `an / ad = 4` and `t = 10`: `W * 0.0505 >= 228 * 0.0505 > 11 > 8 >= b`. Rounding the lower bound up to a
  multiple of `b` therefore stays inside the band.
- `cap.image`: the croppable-to-square rule gives `100 * ad / (an * (100 + t)) <= 1`, so `H <= ceilTo(W, b)`.
  For every preset and every `w`, `ceilTo(textLane(w), b) <= cap(w)`; the smallest margin is 1 px (golden and
  augmented-fourth presets at `w = 918`, text lane 416 px, cap 423 px rounded down to 416). The verifier's
  test suite builds `L*` for worst-case pages in every preset and checks it passes
  (`packages/layout-verify/test/feasibility.test.ts`).

**Why the limits are what they are.** The cap is the binding rule. A row must fill its lane, and an image
followed by a heading (or at the end of the page) must fill a lane on its own, so it can never be narrower than
the text lane. On a 19.5:9 landscape phone that lane is about as wide as the viewport is tall, which forces
the image box to be square or wider, hence the croppable-to-square rule and the margins of section 3.5. The
word limits come from the narrowest measures, and the width limits from the narrowest and widest text lanes.

## 9. Verifier

`packages/layout-verify` implements sections 3 to 7 from this document and the JSON data alone. It must not
import anything from `packages/layout` (`@layout-synth/layout`), not even types; `yarn test` and `yarn typecheck`
fail if it does (`packages/layout-verify/scripts/check-independence.ts`).

```
yarn layout:verify <page.json> <layout.json> [--json] [--max N]
```

Exit status 0 when there are no violations, 1 when there are, 2 when a file cannot be read or parsed. The
report (`report.schema.json`) lists violations sorted by code (in the order of section 6), then `from`, then
`block`; `counts` gives the number per code; at most `N` (default 1000) are listed, with `truncated` set when
more exist.

## 10. Notes for later sessions

- **Search (session 2).** Costs must be integers and ties broken by a fixed order so the layout is a pure
  function of the page. `split` in `presets.json` is the preferred two-way span ratio. Image row heights are
  free within the crop band, the cap and the baseline grid; text row heights within one line of slack.
  Implemented: cost terms, weights, tie-break order and the single-width API are in `COST.md`.
- **Pieces (session 3).** Row heights are step functions, so a row needs no new break when only a height
  changes. Implemented: `solve` and its exactness argument are in `COST.md` section 5.
- **Incremental (session 4).** Canonical form (5.2) makes insert-then-delete comparable byte for byte. Session 4
  replaced format `layout/1` (page-wide pieces, each listing every row) with `layout/2` (row instances), whose
  size follows the number of distinct rows and in which an edit touches only the instances of changed rows.
  Implemented: the edit API is in `COST.md` section 6.
- **Editor (session 5).** Section 4.4 lists the CSS the renderer needs. Fonts load from
  `docs/layout/data/fonts/`.
  Implemented: `apps/editor` (see its README) runs the solver in a Web Worker and applies edit diffs; text
  parity is recorded in 4.4.
