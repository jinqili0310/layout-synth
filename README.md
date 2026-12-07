# layout-synth

A layout synthesizer for whole websites. You give it blocks (text, headings, images, with minimum and maximum
widths and aspect ratios) and a design heuristic (the golden ratio or a modular scale). It decides row breaks
and sizes by a minimum-cost search, like Knuth-Plass line breaking but for boxes. Rows fill the width by
construction, sizes snap to the scale, and every box's position and size is a piecewise function of the
viewport width from 320 to 2560 px. Inserting, deleting or moving a block re-solves only the part it affects.

The contract is [`docs/layout/SPEC.md`](docs/layout/SPEC.md); the cost function and search are in
[`docs/layout/COST.md`](docs/layout/COST.md).

| Path | What it is |
| --- | --- |
| `packages/layout` (`@layout-synth/layout`) | The solver: `solve(page)`, `createSolver(page)` with incremental edits, `evaluateLayout(layout, w)`. |
| `packages/layout-verify` (`@layout-synth/layout-verify`) | An independent verifier that shares no code with the solver: clipping, overlap, misalignment and dead space at every width. |
| `apps/editor` | A Notion-style editor, the first client. Pages are kept in localStorage. See [`apps/editor/README.md`](apps/editor/README.md). |
| `docs/layout` | Spec, JSON Schemas, normative data (presets, font metrics, devices, limits), fuzz report, screenshots. |
| `scripts/layout`, `e2e/` | Data generation and the end-to-end checks. |

## Quick start

Node 22 or later. Yarn 4 comes with the repository (`.yarn/releases`).

```sh
yarn install
npx playwright install chromium   # once, for the e2e checks
yarn editor:dev                   # http://localhost:3002
```

Check a layout by hand: `yarn layout:verify page.json layout.json`.

## Tests

```sh
yarn typecheck                    # every workspace, plus scripts/
yarn test                         # unit tests: layout, layout-verify (with its independence check), editor
yarn layout:e2e                   # verifier CLI, one-width solve, piecewise widths, incremental edits
yarn editor:e2e                   # editor smoke, view controls, pictures and limits, browser-vs-model text parity
yarn layout:fuzz --seed 2026 --pages 6 --max-blocks 300   # a short seeded fuzz run
yarn layout:fuzz                  # the full 100-page run behind docs/layout/FUZZ-REPORT.md
```

The verifier must never import the solver, and the solver must never import the verifier;
`yarn workspace @layout-synth/layout-verify check:independence` and both packages' tests enforce it.

## History

This repository was extracted from a storefront demo monorepo, with the history of the layout work kept.
