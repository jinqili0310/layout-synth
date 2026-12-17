# The test pages

The test fixtures are editor pages the unit and e2e tests build. They come from
`apps/editor/src/model/testPages.ts`, which builds each page with the same function the tests call, so the two
cannot drift (`apps/editor/test/testPages.test.ts` checks it).

**Since R27 they are not on the landing site.** R26 put them there so each could be inspected; the user then
asked for "just the useful make-sense ecomm pages for a demo merchant". A fresh browser now opens only the
Fernwood Coffee shop (`starter.md`): no random page, no engine explainer, no website sample and no every-kind
page, in the sidebar, in All pages or in the menu. The sidebar's "Test pages" group and All pages' "Add the test
pages" button are gone, and so is `?pages=all`.

| Page | Id | Built by | Used by |
| --- | --- | --- | --- |
| Engine explainer | `test-engine` | `sampleDoc` | the e2e scripts opened with `?sample=engine` (builder 01–07, design proof, editor smoke and view), `convert.test.ts`, `samples.test.ts` |
| Website sample | `test-website` | `websiteDoc` | `design-proof.cjs`, `composites.test.ts`, `convert.test.ts`, `samples.test.ts` |
| Every block kind | `test-every-kind` | `everyKindDoc`: one block of each Add tab kind, as Add makes it | Turn into tests (`convert.test.ts`) |
| Random page · seed 1 · 30 blocks | `test-random-1-30` | `randomDoc` (the fuzz generator) | `samples.test.ts` |
| Random page · seed 2 · 200 blocks | `test-random-2-200` | `randomDoc` | `samples.test.ts` |
| Random page · seed 3 · 998 blocks | `test-random-3-998` | `randomDoc` | `samples.test.ts` |

## How the tests still reach them

- `?sample=engine` on empty storage opens the engine explainer, as before (without it, an empty store opens Home
  and a browser with only unedited samples gets the starter, `starter.md` R37); the engine, layout and design-proof
  e2e scripts use it, and in developer mode (`?dev=1`, R52) the Tools menu still makes the sample page, the
  website sample and random pages on demand. A merchant's menu, "More", has none of them.
- `?seed=r26` (tests only, never linked from the UI) builds a browser as R26 left it: the first five starter
  pages, every test page out of the menu, the old footer and no R27 marker. `e2e/builder-07-merchant.cjs` uses it
  for the clean-up case below.
- The unit tests import the builders directly.

## Browsers that got the test pages from R26

On the first load after R27 (`apps/editor/src/model/landing.ts`), once per browser (since R30, keyed on its own
marker `layout-editor:test-cleanup` rather than on the starter version):

- every test page that is still **identical to its fixture** is removed; a test page the user edited (renamed, or
  any block changed) is kept, as their own page;
- the shop pages the browser lacks are added (the product page, Gifts, Coffee club, Brewing guide, FAQ, Shipping
  & returns), with the product page, FAQ and Shipping left out of the menu, as on a fresh site;
- removed pages leave the site's `hidden` list; the site's name, top and footer text are not changed;
- the open page stays open unless it was removed, in which case Home opens.

The whole change is **one undo step**: undo restores the page list, its order, the removed pages and the site
exactly; redo applies it again. The marker `layout-editor:starter` = `2` is set before the change, so a reload
after undo does not run it again. A fresh browser, a browser with only its own pages and `?sample=engine` are not
touched.

**Why the clean-up has its own marker (R30).** Until R30 it ran only while `layout-editor:starter` was older than 2.
A browser that had an R26 tab still open could store the test pages again after a newer tab had already marked the
version, and the clean-up then never ran: the user's browser kept Engine explainer and Website sample. The fixtures
themselves had not changed (every test page, read back through `readDoc`, hashes the same under R26 and now). Now
the clean-up runs once in every browser that has not yet had it, whatever the version, still removing only
unedited pages as one undo step. A test page stays when it was edited, and that includes the per-page settings an
`EditorDoc` stores: picking a Look, a section colour, "Try another" or a spacing step while that page was open
counts as an edit. Such a page is the user's to delete (All pages, or the page's menu).

## Leftover engine pages (R52)

R27 and R37 kept a test page or an engine sample the user had edited. Such a page is still the engine's, not the
merchant's: one user's site "My site" listed "Sample page" first in its sidebar and its menu bar. Now
(`apps/editor/src/model/leftovers.ts`), outside developer mode:

- every page that is a test page (by id) or still recognisably an engine sample (`sampleOf` in `homePage.ts`: the
  sample's block ids), **edited or not**, is removed on the next load, together with the R27 and R37 clean-ups,
  as **one undo step**; the site's menu, `hidden` list and footer Help links lose it;
- the open page stays open unless it was removed; then Home opens, or the first remaining page. A browser left
  with no page at all gets the starter site;
- a notice says what went ("Removed the engine's sample page.", "…sample pages.", "Removed the test pages.") and
  offers **Undo**, which restores every page, the order and the site exactly. The notice sits in the workspace's
  flow, above the hint bar, so it covers neither the canvas toolbar nor the section bar (R54);
- it runs once per browser, decided by its own marker `layout-editor:leftover-cleanup`, so a reload after undo
  keeps the restored pages. `?sample=engine` sets the marker without a change. Developer mode (`?dev=1`) changes
  nothing and does not set the marker, so the clean-up runs on the first load after leaving it.

The merchant UI no longer makes these pages: the empty-store fallback is Home (R37) and the Tools entries that
add them are developer-only (`apps/editor/README.md`, "Developer mode").

## Tests

- `apps/editor/test/testPages.test.ts`: each fixture equals what its builder makes; the landing site is the
  merchant pages only, with the shop pages in the menu; no query but `?seed=r26` stores a test page.
- `apps/editor/test/landing.test.ts`: the clean-up removes unedited test pages, keeps edited ones, adds the
  missing shop pages and hides the right ones, runs once, and leaves fresh, own-page and engine browsers alone;
  it also cleans up a browser whose starter version was already current (R30), and not again after undo. These
  run in developer mode, which keeps edited pages.
- `apps/editor/test/leftovers.test.ts` (R52): an edited Sample page leaves a site that already has the starter, its
  menu and hidden list, with a notice; not again after undo; a browser of samples only gets the starter; the
  user's own page stays and opens; edited test pages go too; developer mode and `?sample=engine` keep them.
- `e2e/builder-07-leftovers.cjs` (R52): the user's browser ("My site" with an edited Sample page first) loses it from
  the sidebar and the menu bar, opens Home and shows the notice, covering no control; its Undo restores the page byte for byte and a
  reload keeps it; `?dev=1` keeps it. Screenshots `leftover-before-1440.png` and `leftover-after-1440.png` in
  `docs/layout/e2e-screenshots/builder-07-dev-tools/`.
- `e2e/builder-07-merchant.cjs`: a fresh browser lists only the 11 merchant pages; every new page verifies with 0
  violations; an R26 browser with one edited test page loses only the unedited ones in developer mode, as one undo step. Screenshots
  in `docs/layout/e2e-screenshots/builder-07-merchant/`.
