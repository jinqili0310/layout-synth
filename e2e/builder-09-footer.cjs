/**
 * Every page has a footer by default, like the top (R60; docs/editor/site.md):
 *   1. a fresh browser (the starter) has the top and footer on every page;
 *   2. a site saved before R60 without a footer (the user's "My site", the top on) gets the default footer, inverse,
 *      on every page, once; so does a site migrated from pages saved before sites existed, which also gets the top;
 *   3. the layout verifier passes with the footer at page widths 320, 390, 820, 1440 and 2560;
 *   4. unticking "Show a footer on every page" is one undo step: undo gives back the identical site and layout;
 *   5. unticked, the footer stays off across a reload, on every page, and the box stays unticked.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-09-section-anchor/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, useShots, shoot, panelTab, outlineIds, verifyNow } = require('./editor-server.cjs');
const { setWidth } = require('./section-reading.cjs');

useShots('builder-09-section-anchor');

const TOP = 'site-top';
const FOOTER = 'site-footer';
const SITE_KEY = 'layout-editor:site';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

/** The stored site, the page list and every drawn box's rectangle: what undo must give back exactly. */
const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  site: localStorage.getItem('layout-editor:site'),
  pages: [...document.querySelectorAll('[data-testid=page-item]')].map((el) => el.textContent),
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height, el.textContent]),
}));

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

/** Opens every page in turn and returns, per page, whether its outline starts with the top and ends with the footer. */
async function everyPage(page) {
  const ids = await page.getByTestId('page-item').evaluateAll((els) => els.map((el) => el.dataset.pageId));
  const seen = [];
  for (const id of ids) {
    await page.locator(`[data-testid=page-item][data-page-id="${id}"]`).click();
    await settled(page);
    const outline = await outlineIds(page);
    seen.push({ id, top: outline[0] === TOP, footer: outline[outline.length - 1] === FOOTER });
  }
  await page.locator(`[data-testid=page-item][data-page-id="${ids[0]}"]`).click();
  await settled(page);
  return seen;
}

const storedSite = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), SITE_KEY);

/** Replaces the stored site with `site` (or removes it), as a browser saved before R60 had it, and reloads. */
async function asSaved(page, site) {
  await page.evaluate(([key, value]) => {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    localStorage.removeItem('layout-editor:site-version');
  }, [SITE_KEY, site === null ? null : JSON.stringify(site)]);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
}

async function main() {
  const { url, stop } = await startEditor();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  const before = process.env.SHOT_BEFORE === '1';
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);

    await step('a fresh browser has the top and the footer on every page', async () => {
      const seen = await everyPage(page);
      const missing = seen.filter((p) => !p.top || !p.footer).map((p) => p.id);
      expect(missing.length === 0, `no top or footer on ${missing.join(', ')}`);
      return `${seen.length} pages`;
    });

    await step('"My site" saved before R60 without a footer gets the default footer on every page', async () => {
      const starter = await storedSite(page);
      const { footer, tones, ...rest } = starter;
      await asSaved(page, { ...rest, name: 'My site' });
      if (before) await shoot(page, 'before-footer-my-site.png');
      const seen = await everyPage(page);
      const missing = seen.filter((p) => !p.footer).map((p) => p.id);
      expect(missing.length === 0, `no footer on ${missing.length} of ${seen.length} pages: ${missing.join(', ')}`);
      const site = await storedSite(page);
      expect(site.footer && site.tones && site.tones[FOOTER] === 'inverse', `stored footer ${JSON.stringify(site.footer)}, tones ${JSON.stringify(site.tones)}`);
      await shoot(page, 'footer-my-site.png');
      return `${seen.length} pages, footer "${site.footer.text}"`;
    });

    await step('a site migrated from pages saved before sites existed has the top and the footer on every page', async () => {
      await asSaved(page, null);
      const seen = await everyPage(page);
      const missing = seen.filter((p) => !p.top || !p.footer).map((p) => p.id);
      expect(missing.length === 0, `no top or footer on ${missing.length} of ${seen.length} pages: ${missing.join(', ')}`);
      const name = await page.getByTestId('site-name').innerText();
      return `${seen.length} pages of "${name}"`;
    });

    await step('the layout verifier passes with the footer at page widths 320 to 2560', async () => {
      const out = [];
      for (const w of [320, 390, 820, 1440, 2560]) {
        await setWidth(page, w);
        const verified = await verifyNow(page);
        expect(/Verified: 0 violations/.test(verified), `${w}: ${verified}`);
        out.push(w);
      }
      await setWidth(page, 1440);
      await page.reload({ waitUntil: 'load' });
      await settled(page);
      return `0 violations at ${out.join(', ')}`;
    });

    await step('unticking the footer is one undo step: undo restores the identical site and layout', async () => {
      await panelTab(page, 'style');
      const box = page.getByTestId('site-footer');
      expect(await box.isChecked(), 'the footer box is not ticked');
      await settled(page);
      const was = await fingerprint(page);
      await box.uncheck();
      await settled(page);
      const off = await fingerprint(page);
      expect(off !== was && !(await outlineIds(page)).includes(FOOTER), 'unticking did not remove the footer');
      await press(page, false);
      expect((await fingerprint(page)) === was, 'undo did not restore the identical site and layout');
      await press(page, true);
      expect((await fingerprint(page)) === off, 'redo did not take the footer off again');
    });

    await step('unticked, the footer stays off across a reload on every page', async () => {
      await page.reload({ waitUntil: 'load' });
      await settled(page);
      const seen = await everyPage(page);
      const shown = seen.filter((p) => p.footer).map((p) => p.id);
      expect(shown.length === 0, `a footer came back on ${shown.join(', ')}`);
      await panelTab(page, 'style');
      expect(!(await page.getByTestId('site-footer').isChecked()), 'the footer box is ticked after the reload');
      await page.reload({ waitUntil: 'load' });
      await settled(page);
      expect(!(await outlineIds(page)).includes(FOOTER), 'the footer came back after a second reload');
      await shoot(page, 'footer-off-after-reload.png');
      return `${seen.length} pages without a footer`;
    });

    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.slice(0, 3).join(' | '));
    });
  } finally {
    await browser.close();
    await stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
