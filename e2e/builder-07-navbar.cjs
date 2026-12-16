/**
 * The menu bar from the site's pages, in an arrangement the merchant picks (R41; docs/editor/site.md, SPEC 2.5
 * "Menu bar arrangements"), on the starter:
 *   1. The menu bar's Block tab lists every page once, as a checklist: the ticked ones are the bar's links.
 *   2. Ticking and unticking a page adds and removes its link, each one undo step; a deleted page leaves the menu.
 *   3. "Menu bar" shows a real preview of each arrangement; each verifies with 0 violations at 1440, 820 and 390
 *      (and 320 and 2560) with nothing outside the bar, clipped or overlapping; below its width the bar is the
 *      compact form. Picking is one undo step, and a reload keeps it.
 *   4. Preview: the bar's links go to their pages, and on a phone the menu button opens the links; Escape closes it.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-navbar/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock, boxOf, verifyNow } = require('./editor-server.cjs');

useShots('builder-07-navbar');
const TOP = 'site-top';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const CHOICES = ['inline', 'split', 'middle', 'centred', 'button', 'compact'];

async function fresh(browser, url, w) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('dialog', (d) => d.accept());
  await page.goto(`${url}/?w=${w}&all=1`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  return { context, page, errors };
}

const menuText = async (page) => (await boxOf(page, TOP).innerText()).replace(/\s+/g, ' ').trim();
const ticks = (page) => page.getByTestId('site-panel').getByTestId('menu-tick');
const tick = (page, id) => page.getByTestId('site-panel').locator(`[data-testid=menu-tick][data-page="${id}"]`);
const storedSite = (page) => page.evaluate(() => localStorage.getItem('layout-editor:site'));
const pageIds = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:index') ?? '{}').pages.map((p) => p.id));

const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  site: localStorage.getItem('layout-editor:site'),
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height, el.textContent]),
}));

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

async function menuBlock(page) {
  await selectBlock(page, TOP);
  await panelTab(page, 'block');
  await settled(page);
}

/** One edit: one undo restores the site and layout exactly, one redo the edit. */
async function undoable(page, name, edit) {
  await settled(page);
  const before = await fingerprint(page);
  await edit();
  await settled(page);
  const after = await fingerprint(page);
  expect(after !== before, `${name}: the edit changed nothing`);
  await press(page, false);
  expect((await fingerprint(page)) === before, `${name}: undo did not restore the site and layout`);
  await press(page, true);
  expect((await fingerprint(page)) === after, `${name}: redo did not give the edit back`);
  await menuBlock(page);
}

async function stepChecklist(page) {
  await menuBlock(page);
  const listed = await ticks(page).evaluateAll((els) => els.map((el) => [el.dataset.page, el.checked]));
  const ids = await pageIds(page);
  expect(JSON.stringify(listed.map((l) => l[0]).sort()) === JSON.stringify([...ids].sort()), `checklist ${listed.map((l) => l[0])} vs pages ${ids}`);
  const on = listed.filter((l) => l[1]).map((l) => l[0]);
  const links = await boxOf(page, TOP).locator('.lc-link').count();
  expect(on.length === links, `${on.length} ticked, ${links} links on the bar`);
  expect((await page.getByTestId('menu-add').count()) === 0, 'the free "+ Add link" is still there');
  return `${ids.length} pages listed, ${on.length} ticked: ${on.join(', ')}`;
}

async function stepTicks(page) {
  expect(await tick(page, 'faq').isDisabled(), 'a seventh page can be ticked');
  await undoable(page, 'untick About', () => tick(page, 'about').uncheck());
  expect(!/About/.test(await menuText(page)), `About still on the bar: ${await menuText(page)}`);
  await undoable(page, 'tick FAQ', () => tick(page, 'faq').check());
  expect((await menuText(page)).endsWith('FAQ'), `FAQ not last on the bar: ${await menuText(page)}`);
  await undoable(page, 'untick FAQ', () => tick(page, 'faq').uncheck());
  expect(!(await menuText(page)).includes('FAQ'), `FAQ still on the bar: ${await menuText(page)}`);
  return `full at six; About unticked, FAQ ticked and unticked: ${await menuText(page)}`;
}

async function stepDeleted(page) {
  await page.getByRole('button', { name: 'New page' }).click();
  await settled(page);
  await page.getByTestId('page-title').fill('Events');
  await settled(page);
  await menuBlock(page);
  // The menu still follows the pages, so a new page joins it ticked (docs/editor/site.md).
  const box = page.getByTestId('site-panel').locator('[data-testid=menu-tick][aria-label^="Events:"]');
  expect((await box.count()) === 1, 'Events not in the checklist');
  expect(await box.isChecked(), 'a new page did not join the menu that follows the pages');
  const id = await box.getAttribute('data-page');
  await settled(page);
  expect((await menuText(page)).includes('Events'), 'Events not on the bar');
  await page.getByTestId('all-pages-open').click();
  await page.locator('[data-testid=page-card]').filter({ has: page.locator('[data-testid=page-card-title][value="Events"]') }).getByTestId('page-card-delete').click();
  await settled(page);
  await page.getByTestId('all-pages-close').click();
  await settled(page);
  await menuBlock(page);
  expect(!(await menuText(page)).includes('Events'), `deleted page still linked: ${await menuText(page)}`);
  expect((await tick(page, id).count()) === 0, 'deleted page still in the checklist');
  return `Events ticked, then deleted: ${await menuText(page)}`;
}

/** What overflows the menu bar's box, is clipped, or overlaps another mark in it. */
function barOverflow() {
  const box = document.querySelector('[data-testid=page] .lp-box[data-block="site-top"]');
  if (!box) return ['no menu bar'];
  const outer = box.getBoundingClientRect();
  const marks = [...box.querySelectorAll('.lc-chip, .lc-nav-toggle')].map((el) => ({ cls: el.className, r: el.getBoundingClientRect(), wide: el.scrollWidth > el.clientWidth + 1 }));
  const out = [];
  for (const m of marks) {
    if (m.r.left < outer.left - 1 || m.r.right > outer.right + 1 || m.r.top < outer.top - 1 || m.r.bottom > outer.bottom + 1) out.push(`${m.cls} outside`);
    if (m.wide) out.push(`${m.cls} clipped`);
  }
  marks.forEach((a, i) => marks.slice(i + 1).forEach((b) => {
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 1 && y > 1) out.push(`${a.cls} overlaps ${b.cls}`);
  }));
  return out;
}

async function pick(page, choice) {
  await menuBlock(page);
  await page.locator(`[data-testid=navbar-style][data-arrangement=${choice}]`).click();
  await settled(page);
  const on = await page.locator('[data-testid=navbar-style][aria-checked=true]').getAttribute('data-arrangement');
  expect(on === choice, `${choice} not marked (${on})`);
}

async function stepArrangements(page, w, shots) {
  const notes = [];
  for (const choice of CHOICES) {
    await pick(page, choice);
    if (shots) await shoot(page, `navbar-${choice}-${w}.png`, boxOf(page, TOP));
    const verified = await verifyNow(page);
    expect(/Verified: 0 violations/.test(verified), `${choice}: ${verified}`);
    const overflow = await page.evaluate(barOverflow);
    expect(overflow.length === 0, `${choice}: ${overflow.join('; ')}`);
    const compact = (await boxOf(page, TOP).locator('.lc-nav-toggle').count()) === 1;
    if (choice === 'compact') expect(compact, 'compact without a menu button');
    if (choice === 'inline') expect(!compact, 'the original bar has a menu button');
    if (choice !== 'inline' && w >= 1440) expect(compact === (choice === 'compact'), `${choice} collapsed at ${w}`);
    if (choice !== 'inline' && w <= 390) expect(compact, `${choice} not compact at ${w}`);
    notes.push(`${choice}${compact ? ' (compact)' : ''}`);
  }
  return notes.join(', ');
}

async function stepUndoReload(page) {
  await pick(page, 'button');
  await press(page, false);
  await menuBlock(page);
  const back = await page.locator('[data-testid=navbar-style][aria-checked=true]').getAttribute('data-arrangement');
  expect(back === 'compact', `undo gave ${back}`);
  await press(page, true);
  const site = await storedSite(page);
  expect(JSON.parse(site).navbar === 'button', `stored ${site}`);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  expect((await storedSite(page)) === site, 'the site changed on reload');
  await menuBlock(page);
  const kept = await page.locator('[data-testid=navbar-style][aria-checked=true]').getAttribute('data-arrangement');
  expect(kept === 'button', `reload gave ${kept}`);
  return 'undo back to compact, redo and reload keep button';
}

async function openPreview(page, device) {
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  if (device) {
    await page.getByTestId(`preview-device-${device}`).click();
    await frame.locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  }
  return frame;
}

const shown = (page, t) => page.waitForFunction((x) => document.querySelector('[data-testid=preview-page]')?.textContent === x, t, { timeout: 10_000 });

async function stepPreview(page) {
  await pick(page, 'split');
  let frame = await openPreview(page);
  await frame.locator('[data-block=site-top] a.lc-link', { hasText: /^Shop$/ }).click();
  await shown(page, 'Shop');
  await frame.locator('[data-block=site-top] a.lc-brand').click();
  await shown(page, 'Home');
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-frame').waitFor({ state: 'detached' });
  frame = await openPreview(page, 'phone');
  const toggle = frame.locator('[data-block=site-top] button.lc-nav-toggle');
  expect((await toggle.getAttribute('aria-expanded')) === 'false', 'the menu starts open');
  await toggle.click();
  const list = frame.locator('[data-testid=nav-list]');
  await list.waitFor({ state: 'visible' });
  expect((await toggle.getAttribute('aria-expanded')) === 'true', 'aria-expanded not set');
  await shoot(page, 'preview-compact-open.png', page.getByTestId('preview-frame'));
  const links = await list.locator('a').allInnerTexts();
  await page.keyboard.press('Escape');
  await list.waitFor({ state: 'hidden' });
  expect((await page.getByTestId('preview-frame').count()) === 1, 'Escape left Preview with the menu open');
  await toggle.click();
  await list.locator('a', { hasText: /^Contact$/ }).click();
  await shown(page, 'Contact');
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-frame').waitFor({ state: 'detached' });
  return `Shop and Home from the bar; on a phone the menu button opens ${links.join(', ')}; Contact followed`;
}

async function stepWidths(browser, url) {
  const notes = [];
  for (const w of [320, 2560]) {
    const { context, page, errors } = await fresh(browser, url, w);
    notes.push(`${w}: ${await stepArrangements(page, w, false)}`);
    expect(errors.length === 0, errors.join('\n'));
    await context.close();
  }
  return notes.join(' | ');
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    for (const w of [1440, 820, 390]) {
      const { context, page, errors } = await fresh(browser, server.url, w);
      if (w === 1440) {
        await step('the checklist lists the pages; the ticked ones are the bar', () => stepChecklist(page));
        await step('ticking and unticking, one undo step each', () => stepTicks(page));
        await step('a deleted page leaves the menu', () => stepDeleted(page));
      }
      await step(`${w}: each arrangement verifies, nothing overflows`, () => stepArrangements(page, w, w !== 820));
      if (w === 1440) await step('the chooser', async () => { await menuBlock(page); await shoot(page, 'navbar-chooser.png', page.getByTestId('navbar-styles')); return 'shot'; });
      if (w !== 820) await step(`${w}: undo and reload keep the arrangement`, () => stepUndoReload(page));
      if (w === 1440) await step('Preview: bar links, and the compact menu on a phone', () => stepPreview(page));
      await step(`${w}: no page or console errors`, async () => { expect(errors.length === 0, errors.join('\n')); return 'clean'; });
      await context.close();
    }
    await step('the arrangements verify at 320 and 2560 px', () => stepWidths(browser, server.url));
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-07-navbar: all ${results.length} steps passed` : `builder-07-navbar: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
