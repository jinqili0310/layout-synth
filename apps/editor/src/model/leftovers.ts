/**
 * Leftover engine pages (R52, docs/editor/test-pages.md): outside developer mode, a page that is still
 * recognisably an engine sample (`sampleOf`, homePage.ts) or a test page is not a merchant's page, even when it was
 * edited, which R37 and R27 kept. The next load removes them once per browser, decided by its own marker, as one
 * undo step with a notice that offers Undo. Developer mode (`?dev=1`) and `?sample=engine` keep them and do not
 * mark the browser, so leaving developer mode cleans up on the next load.
 */
import { devModeFromUrl } from './devMode';
import type { EditorDoc } from './doc';
import { sampleOf } from './homePage';
import type { LandingPlan } from './landing';
import type { Site } from './site';
import { isWebLink, type SiteLink } from './webLinks';
import { OFF_MENU, STARTER_HOME, starterSite } from './starter';
import { PageStore, type KeyValueStorage } from './storage';
import { hideFromMenu, isTestPage } from './testPages';

/** Set once the leftover clean-up has run, so a reload after undoing it does not run it again. */
export const LEFTOVER_KEY = 'layout-editor:leftover-cleanup';

function noticeOf(samples: number, tests: number): string {
  if (tests === 0) return samples === 1 ? 'Removed the engine’s sample page.' : 'Removed the engine’s sample pages.';
  return samples === 0 ? 'Removed the test pages.' : 'Removed the engine’s sample and test pages.';
}

const without = <T extends SiteLink>(links: readonly T[], gone: readonly string[]): T[] => links.filter((l) => isWebLink(l) || !gone.includes(l.page));

/** The site without the removed pages in its menu, its hidden list or its footer's help links. */
function stripped(site: Site, gone: readonly string[]): Site {
  const out: Site = { ...site };
  if (site.hidden) {
    const hidden = site.hidden.filter((id) => !gone.includes(id));
    if (hidden.length > 0) out.hidden = hidden;
    else delete out.hidden;
  }
  if (site.menu) out.menu = without(site.menu, gone);
  if (site.footer?.help) out.footer = { ...site.footer, help: without(site.footer.help, gone) };
  return JSON.stringify(out) === JSON.stringify(site) ? site : out;
}

function isLeftover(id: string, doc: EditorDoc | undefined): boolean {
  return isTestPage(id) || (doc !== undefined && sampleOf(doc) !== undefined);
}

/** `plan` with this browser's leftover engine pages removed as well, or `plan` when there are none to remove. */
export function withLeftovers(plan: LandingPlan | undefined, storage: KeyValueStorage, search: string): LandingPlan | undefined {
  if (storage.getItem(LEFTOVER_KEY) !== null || devModeFromUrl(storage, search)) return plan;
  storage.setItem(LEFTOVER_KEY, '1');
  if (new URLSearchParams(search).get('sample') === 'engine') return plan;
  const store = new PageStore(storage);
  const ids = store.index().pages.map((p) => p.id).filter((id) => !(plan?.removed ?? []).includes(id));
  const gone = ids.filter((id) => isLeftover(id, store.load(id)));
  if (gone.length === 0) return plan;
  const kept = ids.filter((id) => !gone.includes(id));
  const planned = plan?.added ?? [];
  const extra = kept.length === 0 && planned.length === 0 ? starterSite().pages : [];
  const added = [...planned, ...extra];
  const left = [...kept, ...added.map((d) => d.id)];
  const open = plan && !gone.includes(plan.open) ? plan.open : left.includes(STARTER_HOME) ? STARTER_HOME : left[0] ?? STARTER_HOME;
  const order = extra.length > 0 ? extra.map((d) => d.id) : plan?.order?.filter((id) => !gone.includes(id));
  const removed = [...(plan?.removed ?? []), ...gone];
  const engine = removed.filter((id) => !added.some((d) => d.id === id) && isLeftover(id, store.load(id)));
  const tests = engine.filter(isTestPage).length;
  return {
    added,
    removed,
    open,
    ...(order ? { order } : {}),
    ...(plan?.switchTo || extra.length > 0 ? { switchTo: true } : {}),
    site: (site) => {
      const base = plan ? plan.site(site) : site;
      const next = stripped(extra.length > 0 ? hideFromMenu(base, OFF_MENU) : base, gone);
      return JSON.stringify(next) === JSON.stringify(site) ? site : next;
    },
    notice: noticeOf(engine.length - tests, tests),
  };
}
