# layout-synth: notes for coding agents

- The contract is `docs/layout/SPEC.md`. Where it and a file in `docs/layout/data/` disagree, the data file wins,
  except for the scale tables of `presets.json`, which must match the normative SPEC §3.5.
  A change to the model is a spec change: its own commit, with the solver and the verifier kept consistent.
- `@layout-synth/layout` (solver) and `@layout-synth/layout-verify` (verifier) must never import each other,
  directly or through a relative path. Both packages' `test` and `typecheck` scripts fail if they do. Apps may
  import both.
- Types in `packages/layout/src/types.ts` are generated from the schemas (`yarn workspace @layout-synth/layout
  gen:types`); a test fails when they are stale. Regenerate data with `yarn layout:data`.
- Code rules: files of at most 300 lines, functions of at most 50, no default exports, no non-null assertions.
- E2e scripts live in `e2e/` (Playwright, CommonJS) and write their screenshots to
  `docs/layout/e2e-screenshots/<layer>/`; the layout ones are byte-stable across runs.
- Before claiming work is done, run `yarn typecheck`, `yarn test`, `yarn layout:e2e` and `yarn editor:e2e`.
