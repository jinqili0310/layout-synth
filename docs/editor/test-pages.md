# The test pages on the landing site

The landing site holds every page the tests use, as well as the Fernwood Coffee starter pages (`starter.md`), so
each one can be opened and inspected in the editor. They come from `apps/editor/src/model/testPages.ts`, which
builds each page with the same function the tests call (a unit test, `apps/editor/test/testPages.test.ts`, checks
that they are the same and that the landing site is the starter pages followed by these).

| Page | Id | Built by | Used by |
| --- | --- | --- | --- |
| Engine explainer | `test-engine` | `sampleDoc` | the e2e scripts opened with `?sample=engine` (builder 01–07, design proof, editor smoke and view), `convert.test.ts`, `samples.test.ts` |
| Website sample | `test-website` | `websiteDoc` | `design-proof.cjs`, `composites.test.ts`, `convert.test.ts`, `samples.test.ts` |
| Every block kind | `test-every-kind` | `everyKindDoc`: one block of each Add tab kind, as Add makes it | Turn into tests (`convert.test.ts`) |
| Random page · seed 1 · 30 blocks | `test-random-1-30` | `randomDoc` (the fuzz generator) | `samples.test.ts` |
| Random page · seed 2 · 200 blocks | `test-random-2-200` | `randomDoc` | `samples.test.ts` |
| Random page · seed 3 · 998 blocks | `test-random-3-998` | `randomDoc` | `samples.test.ts` |

## Choices

- **Out of the menu, grouped in the sidebar.** The test pages are in the site's `hidden` list, so the shared menu
  still links only the five starter pages. The sidebar lists them under a collapsed **Test pages** group (it opens
  when one of them is open); **All pages** shows a card for each, with "In the menu" unticked.
- **Every block kind** has text in its Text and heading blocks, which Add leaves empty for the user to type in,
  because empty blocks are not laid out.
- **The large random page has 998 blocks**, not 1000: the site adds its top and footer to every page, and the
  model allows at most 1000 blocks on a page (SPEC 2), so with them it holds exactly 1000. For the same reason the
  Tools menu's "Random page" of 1000 blocks now makes room for the site's top and footer.
- **Not included.** The fuzz's other 97 seeds (three are enough to inspect). The design proof, theme, grid, spacing
  and gap e2e all run on the engine explainer or the website sample, so they need no pages of their own. The
  solver's and verifier's fixtures (`packages/*/test`) are raw layout problems, not editor pages.

## Browsers that already have pages

A browser saved before this change keeps its pages. **All pages → Add the test pages (N)** adds the missing ones,
left out of the menu, keeping the open page, as one undo step; afterwards the button reads "Test pages added" and is
disabled. Opening the editor with `?pages=all` does the same on load. Both only add pages that are missing, so they
can be repeated safely.
