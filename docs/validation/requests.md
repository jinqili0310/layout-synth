# Request validation (builder/08-final)

Every request in the project's request ledger (R01–R56), checked again on the final build of `builder/08-final`.
**Check** names what covers the request: an e2e script under `e2e/` (run by `yarn editor:e2e` or
`yarn layout:e2e`), a unit test, or a check outside the repo. **Result** is the outcome on the final build:

- **Pass**: the check ran green on this build.
- **Pass (fixed)**: the request was only partly met before builder/08, and builder/08 completed it.
- **Pass (n/a)**: the request was a one-off or an analysis, so there is no behaviour to re-run.

Gate runs, red/green evidence and the live-site runs are listed under [Gates](#gates).

| Id | Request | Check | Result | Notes |
|---|---|---|---|---|
| R01 | Clone storefront-demo into jinqili0310 | `gh repo view jinqili0310/storefront-demo` | Pass | The repo exists (private). |
| R02 | Layout synthesizer: verifier, row-break search, width functions, incremental re-solve, fuzz, editor | `yarn layout:e2e` (layout-01…04), `yarn test` (packages/layout, packages/layout-verify), `yarn layout:fuzz --pages 100 --max-blocks 1000` | Pass | Fuzz: 100 pages of up to 1,000 blocks, every width 320–2560, edit then undo identical (Gates). |
| R03 | Deploy to GitHub Pages, checking feasibility first | Pages run from `main`; `curl` of the live URL | Pass | The live site returns 200 and serves the final bundle. |
| R04 | Make the repo public and deploy | `gh repo view jinqili0310/layout-synth` | Pass | Public. |
| R05 | Rethink the Kind dropdown | builder-04 | Pass | "Turn into…" picker, including from the keyboard. |
| R06 | Grid system of blocks and gaps that follows the selected rules | builder-05 | Pass | Every box edge lies on a column edge at every width. |
| R07 | Theme packs; only theme colours; placeholder pictures that follow the rules | builder-06-theme, theme-check/selftest | Pass | The independent colour check passes under every pack. |
| R08 | Hide the big grid; show snapping only while moving | builder-05 (steps 2, 4) | Pass | No grid at rest, in Preview or in Download. |
| R09 | Blocks movable, only to places the rules allow | builder-05-move | Pass | Illegal spots show a reason and no target. |
| R10a | Drag from anywhere on the block | builder-05-move (step 2) | Pass | |
| R10b | Pictures follow their section's theme colour | builder-06-theme (step 4) | Pass | Only that section's pictures redraw, with the same seeds. |
| R11 | Compare precedents and find the gaps | — | Pass (n/a) | An analysis, published in chat. Its gaps became R20 (G1–G5). |
| R12 | Plan the valuable gaps for "the tool is the designer" | — | Pass (n/a) | A plan, published in chat. Built as R20 and the builder/07 stack. |
| R13 | While moving, show every legal place, with a hover preview | builder-05-targets, builder-07-live-drag | Pass | |
| R14 | POC only: no Clover, no AI | builder-08-standalone (new) | Pass | A full session (every page, every Look, Preview, Download) makes no request off the editor's origin. Two fresh browsers give the identical layout, stored site and canvas. |
| R15 | Spacing as a small draggable block, showing ratio and relations | builder-06-spacing, builder-07-spacing | Pass | |
| R16 | Spacing blinks on hover, all at once | builder-06-gaps (step 1) | Pass | A mouse sweep lights at most one gap. |
| R17 | Spacing overlaps blocks | builder-06-gaps (step 2) | Pass | |
| R18 | Track requests and check for missing ones | This table | Pass (n/a) | The ledger has no R19. No request was found missing from it. |
| R20 | Close the gaps with the other demo (G1 site, G2 outline, G3 composition, G4 typefaces, G5 starter) | builder-07-site, builder-07-outline, builder-07-composition, builder-07-fonts, builder-07-starter | Pass | |
| R21 | Block and spacing overlap in editing mode | builder-06-gaps (step 3) | Pass | Selection chrome never touches a gap at 390, 820 and 1440 px. |
| R22 | Spacing pointer looks weird | builder-06-gaps (step 4) | Pass | The resize cursor shows only over a gap's handle. |
| R23 | Section bar follows the current section while scrolling | builder-07-section-bar | Pass | |
| R24 | Default width per block kind | builder-07-widths | Pass | Known trade-off: blocks never resized on pages saved before builder/07-widths take the new defaults. |
| R25 | Outline dot follows the current section; one source of truth | builder-07-current | Pass | |
| R26 | Landing page includes all the test pages | builder-07-dev-tools (step 2), builder-07-merchant | Pass | Superseded by R27 and R52: the test pages are behind developer mode (`?dev=1`). |
| R27 | Only useful e-commerce pages for a demo merchant | builder-07-merchant, builder-07-starter | Pass | 11 merchant pages. |
| R28 | Actions and buttons disabled in Preview | builder-07-preview | Pass | Preview is a working shop: menu, product, grind, bag, checkout and contact. |
| R29 | Device sizes in Preview | builder-07-preview | Pass | Every device, and rotation. |
| R30 | Scrollbars not aligned, height moving | builder-07-scrollbars | Pass | |
| R31 | Pages / sections height adjustable | builder-07-sidebar-resize | Pass | |
| R32 | Vite error: failed to resolve decor.ts | apps/editor/test/devServer.test.ts | Pass | The dev server serves the page runtime. |
| R33 | Edit the menu bar: add and remove links | builder-07-menu, builder-08-menu-links (new) | Pass (fixed) | Builder/08 adds links to outside web addresses (backlog b). |
| R34 | Footer spacing and layout | builder-07-surfaces | Pass | |
| R35 | Card spacing and borders | builder-07-surfaces | Pass | |
| R36 | Card input box with nowhere to edit it | builder-07-surfaces | Pass | |
| R37 | Remove the sample page; Home is home | builder-07-home | Pass | |
| R38 | Pick your own theme colour | builder-07-colour | Pass | The derived theme is contrast-checked. |
| R39 | "Try another layout" shows the layouts to pick from | builder-07-variants | Pass | |
| R40 | Optional caption on images | builder-07-caption | Pass | |
| R41 | Menu bar from the current pages; navbar styles | builder-07-navbar | Pass | |
| R42 | More layout styles | builder-07-variants | Pass | |
| R43 | Dragging renders in real time | builder-07-live-drag, builder-08-live-outline (new) | Pass (fixed) | Builder/07 left two drags without the live preview: a move from the outline, and an add onto an empty page. Both are now live (backlog c). |
| R44 | Real-time canvas preview of every layout option; is Rust needed | builder-07-variants | Pass | No Rust needed: a switch takes 15–34 ms. |
| R45 | Footer social media and branding | builder-07-footer-brand | Pass | |
| R46 | Forms with sections shown on conditions | builder-07-forms | Pass | |
| R47 | "Back to top" button | builder-07-back-to-top | Pass | |
| R48 | Buttons editable: where they link | builder-07-buttons | Pass | |
| R48b | Theme lost after move then undo | builder-07-undo-bytes | Pass | Undo restores storage byte for byte. |
| R49 | Content-to-edge spacing too narrow | builder-07-spacing | Pass | |
| R50 | Logo upload; default initial on a theme background | builder-07-logo | Pass | |
| R51 | Buttons editor crowded and hard to edit | builder-07-panel-ux | Pass | |
| R52 | Sample page still alive in the Tools menu | builder-07-dev-tools, builder-07-leftovers | Pass | |
| R53 | Demo video of the workflow | The video file | Pass | Re-recorded on the final build for R56. |
| R54 | Site panel spacing looks bad | builder-07-sidebars | Pass | |
| R55 | Left and right sidebar widths adjustable | builder-07-sidebars, builder-08-toolbar (new) | Pass (fixed) | Builder/08 fixes the toolbar running past an 820 px window (backlog a). |
| R56 | Final e2e and validation, backlog, video, deploy | This table; Gates; the PR | Pass | |
| R57 | Section bar at the top right of the section it controls | builder-09-section-anchor (new) | Pass (fixed) | Added on builder/09-section-anchor: 1 of 12 pass on 9e8a667, 12 of 12 after. Shown for the selected or current section, not on hover. |
| R60 | Every page has a footer by default, like the top | builder-09-footer (new) | Pass (fixed) | Added on builder/09-section-anchor: 4 of 7 pass on 9e8a667, 7 of 7 after. |
| R61 | No overlap: the section bar and tooltips never cover content or other chrome | builder-10-chrome-overlap (new) | Pass (fixed) | Added on builder/10-chrome-overlap: 1 of 13 pass on 6d17bf3, 13 of 13 after. In dense layouts the bar folds into a rail beside the page, with its name as a tooltip. |

## Gates

These ran on the head of `builder/08-final` on an Apple M4 Max. The post-deploy runs against the live site are listed in the PR.

| Gate | Result |
|---|---|
| `yarn typecheck` | OK |
| `yarn test` | 911 of 911 pass: packages/layout 220, packages/layout-verify 338, apps/editor 353. **Flake:** in two earlier full runs, at a machine load average of about 56, one packages/layout test (`composition.test.ts`, "gives back the identical layout after insert then delete, in every composition") hit its 5 s timeout. It passed alone, and in the full rerun above at a load average of about 17. packages/ is unchanged since f8a8ec0. |
| `yarn layout:e2e` | 4 of 4 scripts, 87 checks, 0 failures |
| `yarn editor:e2e` | 51 of 51 scripts, 0 failures (including the 4 new builder-08 scripts) |
| `yarn layout:fuzz --pages 100 --max-blocks 1000` | 100 pages and 65,541 blocks (14 pages with exactly 1,000). Every width from 320 to 2560 px was checked with the device table's image cap: 224,100 widths, **0 violations** (no clipping, overlap, misalignment or dead space). Insert-then-delete and every other edit-then-undo gave the identical layout: **0 of 1,043 failures**. Edits equal a full solve: **0 of 200 differ**. |
| Device aspect ratios | The 9 devices of `docs/layout/data/devices.json` (phone 9:16 and 9:19.5, portrait and landscape; tablet 3:4 and 4:3; laptop 16:10; monitor 16:9; ultrawide 21:9) set the image height caps the fuzz checks at every width. `editor-view` ("every device preset sets its width and fold") lays the sample out at each one, and `builder-07-preview` checks every Preview device and rotation. |
| Backlog a: toolbar at 820 px | `builder-08-toolbar`: 2 of 9 pass on f8a8ec0, 9 of 9 here |
| Backlog b: external menu links | `builder-08-menu-links`: 4 of 10 pass on f8a8ec0, 10 of 10 here |
| Backlog c: live outline and empty-page add | `builder-08-live-outline`: 1 of 5 pass on f8a8ec0, 5 of 5 here |
| Backlog d: reconcile `main` | `origin/main` merged in; it is an ancestor of the head |
| Screenshots | `docs/layout/e2e-screenshots/builder-08-final/` |
