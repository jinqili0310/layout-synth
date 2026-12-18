/**
 * Editing the menu bar's links (R33; docs/editor/site.md), on the starter, at 1440 and at 390 px:
 *   1. With the menu bar selected, its Block tab lists the links and the canvas opens the bar's link editor beside
 *      it (R58 replaced the checklist and the canvas chips; e2e/builder-09-menu-editing.cjs covers it in depth).
 *   2. A link is removed in the bar's editor by keyboard, a page is added there, a link is moved up with ↑ on its
 *      handle and relabelled in the Block tab: each is one undo step, undo gives back the identical site and
 *      layout, and redo the edit.
 *   3. A label that is too long or too wide is flagged and the menu keeps the page title until it fits.
 *   4. The menu holds six links: both "Add link" buttons and a page card's "In the menu" are then disabled.
 *   5. A new page is not added to an edited menu; added and then deleted, its link goes.
 *   6. Preview follows the menu: a relabelled link goes to its page, an added one to its own.
 *   7. The menu survives a reload, and the page verifies with 0 violations.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-menu/;
 * MENU_SHOTS=before names them as the "before" set (taken first, so the run on the old code still makes them).
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock, boxOf, verifyNow } = require('./editor-server.cjs');

useShots('builder-07-menu');
const TOP = 'site-top';
const PREFIX = process.env.MENU_SHOTS === 'before' ? 'before' : 'after';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const LONG = 'Everything you ever wanted to know about our coffee';

const menuText = async (page) => (await boxOf(page, TOP).innerText()).replace(/\s+/g, ' ').trim();
const rows = (page) => page.getByTestId('site-panel').getByTestId('menu-link');
const bar = (page) => page.getByTestId('menu-editor');

/** The label field of the panel's row `i`, opening the row if it is closed. */
async function labelOf(page, i) {
  const field = rows(page).nth(i).getByTestId('menu-link-label');
  if ((await field.count()) === 0) await rows(page).nth(i).getByTestId('menu-link-summary').click();
  return field;
}

async function addInPanel(page, label) {
  await page.getByTestId('site-panel').getByTestId('menu-add').click();
  await page.getByTestId('site-panel').getByTestId('menu-add-dest').selectOption({ label });
}

const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  site: localStorage.getItem('layout-editor:site'),
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height, el.textContent]),
}));

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

/** One menu edit: one undo restores the site and layout exactly, one redo the edit. */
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
  await selectBlock(page, TOP);
}

async function stepShown(page, w) {
  await selectBlock(page, TOP);
  await panelTab(page, 'block');
  await settled(page);
  await shoot(page, `${PREFIX}-editor-${w}.png`, page.getByTestId('site-panel'));
  await shoot(page, `${PREFIX}-canvas-${w}.png`, page.getByTestId('canvas'));
  const n = await rows(page).count();
  const chips = await bar(page).getByTestId('menu-editor-link').count();
  expect(n === 6 && chips === 6, `${n} rows, ${chips} links beside the bar`);
  expect((await bar(page).getByTestId('menu-editor-add').count()) === 1, 'no "Add link" beside the bar');
  return `${n} links listed and on the canvas: ${await menuText(page)}`;
}

async function stepEdits(page) {
  const remove = () => bar(page).getByTestId('menu-editor-remove').last();
  const label = await remove().getAttribute('aria-label');
  await undoable(page, 'remove', async () => { await remove().focus(); await page.keyboard.press('Enter'); });
  expect((await rows(page).count()) === 5, `${label}: still 6 links`);
  await undoable(page, 'add', async () => {
    await bar(page).getByTestId('menu-editor-add').click();
    await bar(page).getByTestId('menu-editor-add-dest').selectOption({ label: 'FAQ' });
  });
  expect((await menuText(page)).endsWith('FAQ'), `FAQ not last: ${await menuText(page)}`);
  await undoable(page, 'move up', async () => { await rows(page).last().getByTestId('menu-link-handle').focus(); await page.keyboard.press('ArrowUp'); });
  const order = await rows(page).evaluateAll((els) => els.map((el) => el.dataset.page));
  expect(order[4] === 'faq', `order ${order.join(', ')}`);
  await undoable(page, 'relabel', async () => (await labelOf(page, 0)).fill('Beans'));
  expect((await menuText(page)).includes('Beans'), `no Beans: ${await menuText(page)}`);
  return `${label}; FAQ added and moved up; Shop relabelled: ${await menuText(page)}`;
}

async function stepLabelRules(page) {
  const second = rows(page).nth(1);
  await (await labelOf(page, 1)).fill(LONG);
  await settled(page);
  const warn = await second.getByTestId('menu-link-warn').innerText();
  expect(/too long|too wide/.test(warn), `warning: ${warn}`);
  expect(!(await menuText(page)).includes('Everything'), 'the too-long label is on the page');
  await second.getByTestId('menu-link-label').fill('WWWWWWWWWWWWWWWWWWWW');
  expect(/too wide/.test(await second.getByTestId('menu-link-warn').innerText()), 'no width warning');
  await second.getByTestId('menu-link-label').fill('');
  await settled(page);
  expect((await second.getByTestId('menu-link-warn').count()) === 0, 'warning left after clearing');
  return warn;
}

async function stepLimit(page) {
  expect((await rows(page).count()) === 6, 'not full');
  expect(await page.getByTestId('site-panel').getByTestId('menu-add').isDisabled(), 'the panel adds a seventh link');
  expect(await bar(page).getByTestId('menu-editor-add').isDisabled(), '"Add link" beside the bar enabled at six');
  const hint = await page.getByTestId('menu-add-hint').innerText();
  await page.getByTestId('all-pages-open').click();
  const off = page.locator('[data-testid=page-card]').filter({ has: page.locator('[data-testid=page-card-menu]:not(:checked)') }).first();
  expect(await off.getByTestId('page-card-menu').isDisabled(), 'a card can add a seventh link');
  await page.getByTestId('all-pages-close').click();
  return hint;
}

async function stepPages(page) {
  await selectBlock(page, TOP);
  await panelTab(page, 'block');
  await rows(page).last().getByTestId('menu-link-remove').click();
  await settled(page);
  const before = await menuText(page);
  await page.getByRole('button', { name: 'New page' }).click();
  await settled(page);
  await page.getByTestId('page-title').fill('Events');
  await settled(page);
  expect((await menuText(page)) === before, `a new page joined the menu: ${await menuText(page)}`);
  await selectBlock(page, TOP);
  await panelTab(page, 'block');
  await addInPanel(page, 'Events');
  await settled(page);
  expect((await menuText(page)).endsWith('Events'), 'Events not added');
  await page.getByTestId('all-pages-open').click();
  await page.locator('[data-testid=page-card]').filter({ has: page.locator('[data-testid=page-card-title][value="Events"]') }).getByTestId('page-card-delete').click();
  await settled(page);
  await page.getByTestId('all-pages-close').click();
  await settled(page);
  const after = await menuText(page);
  expect(after === before, `deleted page still linked: ${after}`);
  return after;
}

async function stepPreview(page) {
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  const shown = (t) => page.waitForFunction((x) => document.querySelector('[data-testid=preview-page]')?.textContent === x, t, { timeout: 10_000 });
  const links = await frame.locator('[data-block=site-top] a').allInnerTexts();
  expect(links.includes('Beans') && links.includes('FAQ'), `preview menu: ${links.join(', ')}`);
  await frame.locator('[data-block=site-top] a', { hasText: /^Beans$/ }).click();
  await shown('Shop');
  await frame.locator('[data-block=site-top] a', { hasText: /^FAQ$/ }).click();
  await shown('FAQ');
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-frame').waitFor({ state: 'detached' });
  return `Beans → Shop, FAQ → FAQ (${links.join(', ')})`;
}

async function stepReload(page) {
  const site = await page.evaluate(() => localStorage.getItem('layout-editor:site'));
  const text = await menuText(page);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  expect((await menuText(page)) === text, `menu after reload: ${await menuText(page)}`);
  const again = await page.evaluate(() => localStorage.getItem('layout-editor:site'));
  expect(again === site, `site changed on reload: ${site} → ${again}`);
  const verified = await verifyNow(page);
  expect(/Verified: 0 violations/.test(verified), verified);
  return verified;
}

async function run(browser, url, w, step) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('dialog', (d) => d.accept());
  await page.goto(`${url}/?w=${w}`, { waitUntil: 'load' });
  await settled(page);
  await step(`${w}: the links in the Block tab and on the canvas`, () => stepShown(page, w));
  await step(`${w}: remove, add, move and relabel, one undo step each`, () => stepEdits(page));
  await step(`${w}: labels that break the rules are flagged`, () => stepLabelRules(page));
  await step(`${w}: six links at most`, () => stepLimit(page));
  await step(`${w}: new and deleted pages`, () => stepPages(page));
  await step(`${w}: Preview follows the menu`, () => stepPreview(page));
  await step(`${w}: reload keeps the menu; 0 violations`, () => stepReload(page));
  await step(`${w}: no page or console errors`, async () => {
    expect(errors.length === 0, errors.join('\n'));
    return 'clean';
  });
  await context.close();
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    await run(browser, server.url, 1440, step);
    await run(browser, server.url, 390, step);
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-07-menu: all ${results.length} steps passed` : `builder-07-menu: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
