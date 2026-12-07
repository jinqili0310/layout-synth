# Layout editor

A Notion-style page editor whose content layout comes entirely from the layout synthesizer
(`@layout-synth/layout`, contract in `docs/layout/SPEC.md`). Nobody writes CSS for the page: you add blocks,
pick a heuristic, and the solver decides rows and sizes at every width from 320 to 2560 px.

## Run

```sh
yarn install
yarn editor:dev          # or: yarn workspace editor dev
```

Open http://localhost:3002. Pages are kept in this browser's localStorage; pictures from local files are
scaled down and kept in IndexedDB (the page stores `local:<id>`), so they stay on this browser.

## Use

- **Blocks** (left): add text, heading 1 to 3 or image; type inline; Enter adds a block below, Backspace on an
  empty block deletes it. Reorder by dragging the handle, with the arrow buttons, or Alt+ArrowUp/ArrowDown.
  Images take an address (https or data URL) or a file; the natural shape is read from the picture, and the
  slider sets how much it may be cropped. "Width limits" sets min/max widths. Input outside the SPEC limits
  is refused with a message and the block is left out of the layout until fixed.
- **Pages**: several pages, a sample page, and random pages of 30, 200 or 1,000 blocks (the session 4 fuzz
  generator).
- **View**: heuristic (golden ratio or a modular scale), width slider or number, device presets from
  `docs/layout/data/devices.json`, "Fit window", and outlines.
- **Verify** runs the independent verifier (`@layout-synth/layout-verify`) on the current layout at every width.

The solver runs in a Web Worker: a page is solved once when loaded (about 1 s for 1,000 blocks), then each
edit uses the incremental API and applies the returned diff (tens of milliseconds). Text is drawn as the
model's own lines (`breakLines`, SPEC 4.4) with the bundled Inter font.

## Test

```sh
yarn workspace editor test        # unit tests (vitest)
yarn workspace editor typecheck
yarn editor:e2e                   # Playwright: smoke, view controls, pictures and limits, text parity
node e2e/editor-view.cjs          # heuristics, device presets, fit window, random pages, Verify
node e2e/editor-images.cjs        # local pictures in IndexedDB across reloads, refused input
BROWSERS=chromium,webkit,firefox node e2e/editor-text-parity.cjs
node e2e/editor-screenshots.cjs   # refreshes docs/layout/screenshots/
```

The e2e scripts reuse a server on port 3002 (or `EDITOR_URL`) and otherwise start one. The parity check
recomputes the SPEC 4.3 lines from `docs/layout/data/font-metrics.json` itself and, for every text box on
five random pages at 13 widths, asserts that the drawn lines equal the model's and that each line's real
width fits its box. Results are in SPEC 4.4.

The smoke, view and pictures checks save screenshots of their key steps to
`docs/layout/e2e-screenshots/05/`.
