# Grid: proportion, spacing, snapping and moving blocks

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

- **Spacing.** A three-way segmented control, Tight / Normal / Roomy. Normal is exactly today's output. Each gap
  role can also be stepped on its own, by dragging a gap on the canvas or with the ladder below the cards; the
  control then reads "Custom" (`docs/editor/spacing.md`).
- **Live summary** under both, from the frame the layout uses at the current width, e.g. "12 columns ·
  32 px gutters · 56 px margins · 24 px between rows · 56 px before a heading at this width".

**Canvas.** No grid is drawn at rest: there is no "Show grid" toggle, and the page looks as it will in
Preview and Download. (A user correction replaced the first version's always-on overlay: "no need to show the big
grid to user, but when user moves block, it should indicate that it can only move by grid".) The grid appears
only while a block is being resized or moved, and only for the row being edited (`ui/DragCues.tsx`):

- the row's lane columns as faint strips, and every edge the block can snap to as a faint line (dashed for a
  ratio guide);
- the snap target as a strong line, and a ghost outline where the block will go. The ghost jumps from one snap
  point to the next; it never follows the pointer smoothly;
- a label by the pointer: what the drop gives ("6 of 12 columns", "Golden 62 / 38", "Above Text …", "… · into the
  section …") or why it is not allowed;
- the first time anyone drags, one extra line: "Blocks snap to the page grid." (remembered in localStorage).

All positions are the solver's own frame edges (`model/grid.ts`), from the `WidthFrame` `placeLayout` positions the
boxes with, so the cues can't drift from the layout. On drop the ghost settles into place (220 ms) and the cues go;
Escape cancels and they go at once.

**Moving blocks.** Press anywhere on a block and move (pointer events, `ui/useBlockMove.ts`); the tab's grip
still works, and Alt+↑ / Alt+↓ moves the selected block a place (as the tab's arrows do). A press only becomes a
move after 4 px, so clicking still selects. To leave room for that, **a click on an unselected block selects it;
a second click, or a double-click, opens it for typing.** Blocks show a grab cursor, grabbing while moving.

- An outline of the block stays under the pointer at the point it was grabbed. Every pointer position is
  judged by `model/dropJudge.ts`, and only drops the solver accepts are offered:
  - above or below the nearest block (a blue line); near a block's top or bottom edge this always wins;
  - beside a block, on its left or right quarter, in tiers of 8+ columns: a snapped split, with the row grid and
    a ghost. The pointer's depth into the quarter sets the share: about a quarter of the row at the outer edge,
    up to two thirds at the inner edge, snapped to the nearest column edge or guide (`splitPoint`);
  - into another section: the label names it.
- Anywhere else the cursor is "not allowed", the label gives the reason ("Nothing can sit beside a heading",
  "Side by side needs 8 or more columns; widen the page", "It is already here", …), no target is highlighted
  and nothing is previewed (the legal targets stay faint).
  Letting go there sends the block back with a short animation and changes nothing.
- **Every legal target is shown when the move starts** (`ui/TargetMap.tsx`). Each target is drawn faintly:
  - a thin line for every place between blocks (a stronger one between sections);
  - a dashed outline for every beside spot, at the split it would take there, labelled "6 of 12 columns" or
    "Golden 62 / 38";
  - the column grid of every section.
  The nearest legal target under the pointer is highlighted and the others stay faint. The two places that leave
  the block where it is are not drawn.
- **One legality for both.** The list comes from `legalTargets` and the drop from `judgeDrop`
  (`model/dropJudge.ts`), and both apply the same rules in `model/dropRules.ts`. A unit test checks that every
  drop the judge allows is in the list, and that each listed target, hit at its own point, judges to itself.
- **Live reflow.** While the block is held over a legal target, the page itself shows the layout that drop
  gives: the other blocks re-flow around the block's spot. See "Live drag" below.
- A drop is one undo step; undoing it gives the identical layout.
- The result is only ever a block order plus span / beside hints, so the solver still places everything.

**Snapping.**

- **Resize.** Dragging a block's edge snaps to the nearest column edge or ratio guide in its lane, never to a
  free pixel. While dragging, the cues above show the row's columns and guides, the target as a strong line and
  a label such as "4 of 12 columns" or "Golden 38 / 62". Letting go sets the block's `span` hint (twelfths, SPEC 2.6):
  - a column edge at `c` columns in an `n`-column tier sets the span whose preferred column count is `c`;
  - a guide sets the narrow or wide nominal span of that ratio split (3.6).

  The solver then chooses the actual row, so a block can't end up off the grid.
- **Drag.** Dropping a block (moved as above, or from the Add palette) on the left or right quarter of
  another block makes the two a pair: the left one gets the span of the snapped split, the right one gets the
  rest and `beside: true`. The split snaps to the column edge or ratio guide of that block's lane nearest the
  pointer's share (see Moving blocks), and the cues mark it while dragging. The move or add is one undo step. Headings are never split
  (the drop is refused with a reason); dropping on the middle half of a block reorders as before.
- Hints count only from 8 columns (SPEC 2.6). At 4 columns the resize label and the Style tab's summary say
  "Widths apply on wider screens".

## Live drag

Every drag on the canvas renders live (R43): moving a block, resizing it by its side, dragging a gap, and dragging
a block from the Add tab onto the page. While the pointer is held, the page shows the real layout the drop would
give, not a ghost.

- **Real solver frames.** Each frame is the page after that gesture (`model/liveDrag.ts`, `docAfterGesture`, the
  same function the drop commits), re-solved incrementally on a dedicated worker (`ui/liveDrag.ts`). So it keeps
  the grid, the scale and every rule; nothing is placed by pixels. On a spot the rules refuse, the "can't drop
  here" cue shows and the layout stays as it was.
  - Moving: the other blocks re-flow around the block's prospective spot.
  - Resizing: the width steps through the snapped spans, and the row re-solves as the handle passes each snap
    point.
  - Gap: every gap of the role takes the new step, and the page re-flows.
  - Adding: the new block appears in place. It is made once at drag start, so the preview and the drop add the
    very same block. On an empty page, anywhere over it shows the block as the page's first, and the empty-page
    note gives way to it (builder/08).
  - Outline (builder/08): a block dragged in "On this page" shows the page with the block moved to the slot under
    the pointer (the `slot` gesture, `moveTo` as the outline drop commits it; `ui/outlineDrag.ts`). Dragged on
    over the canvas, it is drawn on the legal target there, like a move on the canvas.
- **Smooth.**
  - A solve is asked for only when the gesture's key changes (the target with its snapped split, the span, the
    gap steps; `gestureKey`), not on every pointer move.
  - Asks are coalesced to at most one per animation frame. A newer ask replaces one that has not been sent, and
    replies for an older key are dropped.
  - Frames are drawn through the shared preview layer (`ui/previewLayer.ts`, the one "Try another layout" uses;
    docs/editor/composition.md): at most one per animation frame, the newest wins.
  - Boxes slide between solved positions with transforms (`useBoxMotion`, 180 ms), and back to the page at once.
    There is no motion under `prefers-reduced-motion` or above 400 drawn boxes.
  - Pages above `LARGE_PAGE_BLOCKS` (400) blocks are solved at most every `LARGE_PAGE_MS` (120 ms), so a big page
    lags a little but never freezes.
- **Commit equals preview.** Letting go commits the target under the pointer (`finish()`), as one undo step. When
  its frame is on screen, the commit is that frame byte for byte, and the frame stays until the editor's own layout
  is the same page. A release in the few ms before the frame comes commits the target its cue names, solved by the
  editor. Undo gives the identical pre-drag layout, and the stored page byte for byte (`starter.md`, "Seeding rules").
  Escape, or letting go off the page or on a refused spot, restores the original, with no history entry and
  nothing stored. Frames are never stored mid-drag.
- **Keyboard.** Alt+↑/↓ (move) and Alt+↑/↓ on a selected gap already commit a solved layout at once. There is no
  keyboard resize.
- **Not live.** Moving a block in the outline (sidebar), and adding to an empty page, keep their drop cues.
- **Reusable.** `useLiveDrag(doc, width, mainLayout)` (`ui/useLiveDrag.ts`) returns `{ view, active, begin, want,
  finish, cancel, drawn }`:
  1. `begin()` starts a preview of the current page.
  2. `want(gesture)` asks for a candidate. Any candidate page can be previewed with
     `{ kind: 'doc', key, doc }`, e.g. a layout picker's option.
  3. `finish()` returns the gesture to commit (apply it with `docAfterGesture`); `cancel()` restores the page.

  The canvas draws `view` instead of the page. `ui/liveWatch.ts` adapts it to each drag's cues. A `view` is a
  `PreviewFrame` (previewLayer.ts) with the page's bands and tones added; a caller that already has a solved
  candidate uses `usePreviewLayer` directly, as the layout picker does.
- **Measured** (`e2e/builder-07-live-drag.cjs`, production build, Chromium, 1440 px):

  | Page | Target change → re-flowed frame | Solve round trip | Main thread per frame |
  | --- | --- | --- | --- |
  | Home (starter), sweep of 12 targets | median 25–37 ms, p95 83–137 ms | median 24–33 ms | median 1.8–2.6 ms, p95 2.7–4.1 ms |
  | Home, a resize snap | 17–26 ms | 16–28 ms | 2–2.5 ms |
  | Home, a gap step (a full solve: the settings change) | 54–142 ms | 77–133 ms | about 2.5 ms |
  | 1,000 random blocks (throttled) | median 190–440 ms | median 64–102 ms | median 7.7–11.2 ms, p95 13.5 ms |

  There were no long tasks on Home, and the frame gap p95 was 16.7 ms. The solver runs off the main thread, so its
  time adds latency, not jank. The main-thread work stays under one 16 ms frame.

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
  - No overlay, toggle or cues at rest; none in Preview or Download.
  - Drag-resize a block; the cues show the lane's columns and guides as the design has them, the snap line is
    on a column edge or guide, the first drag shows the hint, the resulting span hint gives a box whose edge lies
    on a column edge or guide, and the cues are gone after the drop.
  - Sweep the width (390–1920 px) under three proportion × spacing pairs, and drag the width ruler; every box
    edge lies on a column edge or guide of the design recomputed by `e2e/design-proof/model.cjs`.
  - Drag a block by its body onto the right quarter of another; the cues and ghost are on the design's columns
    or guides, the pair shares a row and splits at the snapped x, and the cues are gone after the drop.
  - `Verified: 0 violations`.
  - Screenshots go to `docs/layout/e2e-screenshots/builder-05/`.
- **e2e `builder-05-move.cjs`.**
  - A click selects, a second click types; blocks show a grab cursor.
  - The lifted outline follows the pointer at its grab offset; the cursor is "grabbing".
  - Drag by the body above, below, beside (snapped) and into another section; each gives `Verified: 0
    violations`, and undo gives the identical layout (every box's position compared).
  - Beside a heading, and side by side at 390 px, are refused with their reason, show no target, and the block
    goes back unchanged. Escape cancels a move.
  - The tab's grip still moves a block; Alt+↓ / Alt+↑ move the selected one.
  - Screenshots go to `docs/layout/e2e-screenshots/builder-05-move/`.
- **e2e `builder-05-targets.cjs`.**
  - At rest, after a drop and after Escape there is no target map and no preview.
  - At the start of a move, the slots, beside spots and section grids drawn equal both the model's count and a
    count worked out from the drawn page alone. A heading gets no beside spots, and neither does any block at
    390 px.
  - Hovering a slot, a beside spot and a slot in another section activates exactly that target. Its live frame
    arrives, and the drop gives the previewed boxes and `Verified: 0 violations`; undo restores the layout.
  - On an illegal spot nothing is active and nothing is previewed.
  - Screenshots go to `docs/layout/e2e-screenshots/builder-05-targets/`.
- **e2e `builder-07-live-drag.cjs`.** On a fresh Home at 1440 and 820 px, with `?live-verify`:
  - Mid-move, before the pointer is let go, the sibling boxes are at the solver's positions for the target and
    nothing is stored. The drop commits the identical layout, a reload (a full solve) draws it again, and undo
    restores the identical layout and storage.
  - Escape mid-drag restores the layout at once and stores nothing.
  - Mid-resize, the width shows each snapped span.
  - A gap drag and an add from the Add tab preview live and commit what they showed.
  - Every shown frame has 0 violations.
  - The frame timings are printed, and `LIVE_BIG=1` adds the 1,000-block page.
  - Mid-drag screenshots at 1440 and 390 px go to `docs/layout/e2e-screenshots/builder-07-live-drag/`.
