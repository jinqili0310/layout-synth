# Spacing as small blocks

User request: "spacing should also be treated like a small block so we can drag and see, and it will be clearer to
see its ratio and relations".

The page's gaps can now be hovered, selected and dragged like small blocks:

- the left and right margins;
- the gutter between boxes side by side;
- the gap between rows;
- the gap before a section.

Each gap changes in steps of the spacing scale only, and only to steps that keep every layout rule. Nothing is
drawn at rest.

## Model (SPEC 2.1, 2.4, 3.5)

- **Per-role steps.** A page has an optional `spacing` object: `{margin?, gutter?, rowGap?, sectionGap?}`.
  - Each field is an integer in [-8, 8]: how many steps along the preset's `spacingScale` that role moves, on top
    of the density.
  - The step of role `f` is `o(density) + spacing[f]`, where o is -1 for tight, 0 for normal and +1 for roomy.
  - Tight, Normal and Roomy are therefore just all four steps at -1, 0 or +1.
  - The offsets are page-wide, not per section, so every gap of one role is the same everywhere on the page.
- **Pinned 8-column window.** In the 8-column tier (560–1023 px) the margin and gutter never move. They are pinned
  by the image height cap on landscape phones (SPEC 3.5, 8). Dragging them there says so: "Fixed between 560 and
  1023 px by the 8-column window".
- **Spacing rules** (SPEC 3.5), checked in every tier by the solver (`spacingProblems`) and, independently, by
  the verifier (`input.limit`):
  1. `spacing.scale`: the step stays on the scale.
  2. `spacing.full`: the full lane at the tier's narrowest width is at least 272 / 480 / 848 px (4, 8 and 12
     columns).
  3. `spacing.text`: the text lane is at least 228 px at the narrowest width and at most 712 px at the widest.
  4. `spacing.columns`: every column is at least one baseline wide.
  5. `spacing.order`: `rowGap ≤ sectionGap`.
- **Every value comes from the rules.** Every value is a spacing-scale member, so a multiple of the baseline.
  There are no free pixel values and nothing per breakpoint by hand.
- **Normalised storage** (`model/spacing.ts` `withSteps`):
  - all four steps equal to -1 or +1 are stored as `density: tight` or `density: roomy`;
  - all four at 0 store nothing;
  - anything else stores `spacing` with its non-zero fields only, and no density.
  So existing pages don't change, and the Tight, Normal and Roomy cards stay presets. The cards show **Custom**
  when the roles differ from every preset.
- **Loading.**
  - Stored or pasted `spacing` with unknown keys, non-integers or steps that break a rule is dropped
    (`model/storage.ts`).
  - Choosing another proportion keeps the steps only if the new preset accepts them (`setHeuristic`).
  - Choosing a preset card clears `spacing`.

## UI

- **Gaps are empty space** (`model/gaps.ts`). Every gap rectangle is clipped around the boxes (`freeParts`):
  - the margins, down the page, split around any box that reaches into them;
  - the gutter between two boxes side by side, paired by geometry (the nearest box to the right that shares
    rows with it, nothing in between), over the rows both share;
  - the band above each row;
  - the column gutters and the column grid drawn during a block move, also split around every box.
  Section backgrounds are not boxes: a margin beside a coloured section is still the margin.
- **Hit zones.** Each gap has a transparent hit zone. It is the gap itself, grown towards 8 screen px only into
  free space (`hitRect`), so it never covers a block; a thin gap between two blocks stays a thin target. Nothing is
  drawn at rest, and the page looks as it will in Preview and Download. The hit zone keeps the normal cursor.
- **Selected block's chrome wins.** A selected block's chrome (its outline, the tab above it, the "+" buttons and
  the resize dots) reaches outside the block (`CHROME_REACH`, and `TAB_REACH` for the tab, which never wraps). Gaps
  are cut where the chrome reaches (`chromeArea`, `outside`), and the hit zones grow with the chrome among the
  obstacles. So no gap hatch, hit zone or handle ever sits under the chrome, and the pointer on a handle or a "+"
  never lights a gap. While a block is selected, the gutter right beside it is therefore not hoverable.
- **Hover** (after Figma's auto layout, Webflow and Framer; Shopify keeps spacing in the settings panel, which our
  ladder does). Once the pointer has rested on a gap for 120 ms, that one gap fades in (100 ms):
  - a light pink diagonal hatch, not a solid fill;
  - one small pill handle at the gap's centre (on a tall margin, the centre of its part on screen), lying along the
    gap; its hit area is 28 × 20 screen px at most, inside the gap;
  - a value badge next to the handle, e.g. "24".
  The resize cursor (↕ for a row or section gap, ↔ for a margin or gutter) shows only on the handle. No relatives,
  no column gutters, no label. Passing the pointer over the page lights nothing. With `prefers-reduced-motion`
  there is no fade, but the delay stays.
- **Select.** A click anywhere on a gap selects it; the Style tab opens with the ladder scrolled to the selected
  role. Selecting or dragging a gap lights it and every other gap of the same role, because they
  move together. For a gutter, the column gutters of the frame light up too. A label gives the real derived
  relations, e.g. "Row gap 24 px · step 3 · ≈ 0.4× margin · ¾ gutter · ≈ 0.4× section gap". The step counts from
  1 at the smallest member of the scale.
- **Ladder.** The Style tab shows the spacing ladder under the Spacing cards:
  - margin, gutter, row gap and section gap, each with its value, its scale step and a bar;
  - − and + buttons, disabled with the reason as their tooltip;
  - the selected role marked, with its relation line.
- **Drag** (`ui/useGapDrag.ts`). Only the handle drags: a press on it becomes a drag after 4 px, the same feel as
  moving a block, and the resize cursor stays on until the drop. A press elsewhere on the gap drags nothing.
  - The pointer's travel along the gap's axis asks for a size, and the nearest step on the scale is shown. The
    chips jump from step to step; they never follow the pointer smoothly.
  - On a legal step, every gap of the role takes the new size and the page re-flows live, as for block moves (see
    "Live drag" in grid.md).
  - On a refused step, the label names the rule (e.g. "A section gap can't be smaller than the row gap"), the
    cursor is "not allowed", and there is no preview.
  - Letting go on a legal step commits it as one undo step, and undo restores the identical layout. Letting go on
    a refused step, or pressing Escape, changes nothing.
- **Keyboard.** With a gap selected, Alt+↑ makes its role one step larger and Alt+↓ one step smaller. A refused
  step shows its reason under the ladder.
- **During a block move.** Every gap is drawn faintly while a block moves, so the spacing around the drop spots
  stays visible.

## Insets (R49, SPEC 3.8)

Content keeps an inner inset from its surface's edge. The inset depends only on the width tier: the smallest
spacing-scale member ≥ 16, 20 or 24 px for 4, 8 or 12 columns (`insetOf` in the solver and an independent copy in
the verifier's `inset.ts`). It is never set per element.

- **Floors.** In every density, the page margin is at least the inset, and the section gap is at least the
  smallest member ≥ 2 × inset. Section colour bands bleed half a section gap, so band content is always at least
  one inset from the band edge. A step below a floor is clamped (`moveTier`). The ladder shows the reason under
  the role, e.g. "Kept at 16 px here so content stays at least 16 px from its edge"
  (`ladder-<role>-floor`).
- **Section openers.** A row opens a section (it gets the section gap, not the row gap) when its first box is a
  heading, a menu bar or a footer, or when the row before it holds a menu bar. So the hero below the nav and the
  footer each get a full band edge.
- **Banners.** The moving banner's track is inset by the tier's inset on both sides
  (`compositeMarks.ts` `banner`), so its text never starts flush at the strip edge.
- **Verifier rule `inset`.** It checks that the margin and the section gap of every frame meet the floors.
  The rule is red on the old solver: a 30-page seeded fuzz (seed 49) reports 54 `inset` violations against it.
  The new code reports 0 in seed 49 (30 pages) and seed 1 (100 pages).
- **Byte-identity.** Stored documents don't change: the floors only clamp the solved values. A site saved
  with tight density reloads without being rewritten.

## No Spacer block

Gaps come only from the rules. A free-standing spacer would bring back free pixel values and break the rule that
every row fills its lane.

If extra air inside a section is ever needed, the cleanest option is a **Spacer block kind** with these
properties:

- its height is chosen from the spacing scale (`step` 1–4) and it always takes the full lane;
- it is solved as a one-row fixed-height box, like a divider;
- the verifier checks the height is a scale member.

This is not built; it is a proposal only.

## Tests

- **Solver and verifier** (independent code):
  - `spacingProblems` and the verifier's re-derivation agree for every heuristic × density × random offsets;
  - red-case fixtures for each rule;
  - the feasibility test covers every preset at its extreme legal steps;
  - the fuzz draws random legal offsets.
- **Editor unit tests** (`apps/editor/test/spacing.test.ts`): normalisation to presets, step refusals with
  reasons, step options, nearest-step snapping, relations, the gap rectangles of a placement, and storage
  validation.
- **e2e** (`e2e/builder-06-spacing.cjs`, part of `yarn editor:e2e`):
  - nothing is drawn at rest;
  - resting on a gap outlines that one gap with no label; selecting it lights every gap of the role, with the
    label;
  - a drag shows only scale values, and the drop equals the preview with 0 violations;
  - undo gives the identical layout;
  - a refused step names its reason and changes nothing, and so does a pinned margin at 800 px;
  - Escape cancels;
  - every drag starts on the gap's handle;
  - select, Alt+↑/↓ and the ladder buttons work, and Custom is shown.
  Screenshots go to `docs/layout/e2e-screenshots/builder-06-spacing/`.
- **e2e** (`e2e/builder-06-gaps.cjs`, part of `yarn editor:e2e`):
  - a pointer sweep over the page (30 px steps every 16 ms) never draws more than one gap outline and never a
    label;
  - on the website sample at 390, 820 and 1440 px, fitted and zoomed out, no hit zone covers a block at rest, and
    while a block moves no gap chip and no column strip covers one;
  - with a heading, an image, a text and a beside pair selected at 390, 820 and 1440 px, no gap hatch, chip, hit
    zone or handle touches the selection's chrome, at rest and with the pointer on each bottom handle and the
    bottom "+", and the pointer there lights no gap (466 overlaps on the code before this check);
  - the computed cursor is the default over a gap's body, ↕ or ↔ only on its handle, and never a resize cursor
    over a block; a press on a gap's body drags nothing, and a click selects it.
  Screenshots go to `docs/layout/e2e-screenshots/builder-06-gaps/`.
- **Gap invariant** (`apps/editor/test/gaps.test.ts`): over 40 fuzzed pages (every proportion, density and random
  role offsets) at nine widths, no gap, column gutter or hit zone (at three zoom levels) covers a box, and every
  gap lies on the page. With a block selected, no gap part, hit zone or handle overlaps its chrome or any box, and
  every handle lies in its gap.
