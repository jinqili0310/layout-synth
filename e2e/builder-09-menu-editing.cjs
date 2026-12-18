/**
 * Editing the menu's links in one ordered list, on the menu bar and in the Site panel (R58, builder/09;
 * docs/editor/site.md "Editing the menu"), on the starter at page widths 1440, 820 and 390:
 *   1. Clicking the menu bar on the canvas opens the bar editor next to it, which overlaps neither the bar nor its
 *      selection chrome and is not clipped by the canvas or the window. Opening it saves nothing.
 *   2. On the bar: a link dragged to another place, renamed inline, removed and a page added, each one undo step
 *      that undo reverses to the identical site and layout (and redo gives back).
 *   3. Six links at most: both "Add link" controls are disabled with the limit's message.
 *   4. In the panel: a web link added (an http address refused), a link dragged, and a link moved with the arrow
 *      keys on its focused handle; a row opens to its label and destination.
 *   5. The footer's Shop column mirrors the menu, and a reload keeps the site byte for byte.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-09-menu-editing/;
 * MENU_SHOTS=before names them as the "before" set (taken first, so the run on the old code still makes them).
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock, boxOf, verifyNow } = require('./editor-server.cjs');

useShots('builder-09-menu-editing');
const TOP = 'site-top';
const FOOTER = 'site-footer';
const PREFIX = process.env.MENU_SHOTS === 'before' ? 'before' : 'after';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const URL_OK = 'https://www.instagram.com/northbeans';
const LONG = 'Everything you ever wanted to know about our coffee';

const textOf = async (page, id) => (await boxOf(page, id).innerText()).replace(/\s+/g, ' ').trim();
const bar = (page) => page.getByTestId('menu-editor');
const barRows = (page) => bar(page).getByTestId('menu-editor-link');
const panel = (page) => page.getByTestId('site-panel');
const panelRows = (page) => panel(page).getByTestId('menu-link');
const barLabels = (page) => bar(page).getByTestId('menu-editor-label').allInnerTexts();
const panelLabels = (page) => panelRows(page).locator('.item-title').allInnerTexts();
const siteJson = (page) => page.evaluate(() => localStorage.getItem('layout-editor:site'));

const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  site: localStorage.getItem('layout-editor:site'),
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height, el.textContent]),
}));

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

/** Clicks the menu bar on the canvas, which selects it and opens the bar editor. */
async function openBar(page) {
  if ((await bar(page).count()) === 1) return;
  await boxOf(page, TOP).click({ position: { x: 4, y: 4 } });
  await bar(page).waitFor({ timeout: 5_000 });
}

async function openPanel(page) {
  await selectBlock(page, TOP);
  await panelTab(page, 'block');
  await settled(page);
}

/** One menu edit: one undo restores the site and layout exactly, one redo the edit. */
async function undoable(page, name, edit, reopen = openBar) {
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
  await reopen(page);
}

/** Drags a row by its handle onto the middle of another row, with the mouse, in small steps. */
async function drag(page, handle, onto) {
  const a = await handle.boundingBox();
  const b = await onto.boundingBox();
  expect(a && b, 'nothing to drag');
  const down = b.y > a.y;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, b.y + b.height / 2 + (down ? 4 : -4), { steps: 10 });
  await page.mouse.up();
}

const moved = (list, from, to) => list.filter((_, i) => i !== from).toSpliced(to, 0, list[from]);

/** The bar editor's rectangle against the bar, the selection chrome, the canvas's visible area and the window. */
const geometry = (page) => page.evaluate(() => {
  const rect = (el) => el && el.getBoundingClientRect();
  const editor = document.querySelector('[data-testid=menu-editor]');
  const r = rect(editor);
  const hits = (o) => o && r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom;
  const canvas = rect(document.querySelector('[data-testid=canvas]'));
  const others = [
    ['the bar', rect(document.querySelector('[data-testid=page] .lp-box[data-block="site-top"]'))],
    ['the tab', rect(document.querySelector('[data-testid=block-tab-handle]'))],
    ...[...document.querySelectorAll('[data-testid=selection] .plus')].map((el) => [el.dataset.testid, rect(el)]),
  ];
  const problems = others.filter(([, o]) => hits(o)).map(([name]) => `overlaps ${name}`);
  if (r.left < canvas.left || r.right > canvas.right || r.top < canvas.top || r.bottom > canvas.bottom) problems.push('outside the canvas');
  if (r.right > window.innerWidth || r.bottom > window.innerHeight) problems.push('outside the window');
  const cut = [...editor.querySelectorAll('*')].filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible' && !el.matches('input, select'));
  if (cut.length > 0) problems.push(`${cut.length} clipped elements`);
  return { problems, size: `${Math.round(r.width)}×${Math.round(r.height)} at ${Math.round(r.left - canvas.left)},${Math.round(r.top - canvas.top)}` };
});

async function stepBefore(page, w) {
  await openPanel(page);
  await shoot(page, `${PREFIX}-panel-${w}.png`, panel(page).getByTestId('site-top-fields'));
  await boxOf(page, TOP).click({ position: { x: 4, y: 4 } });
  await settled(page);
  await shoot(page, `${PREFIX}-canvas-${w}.png`, page.getByTestId('canvas'));
  return 'shot';
}

async function stepOpen(page, w) {
  const site = await siteJson(page);
  await openBar(page);
  const n = await barRows(page).count();
  expect(n === 6, `${n} links in the bar editor`);
  const g = await geometry(page);
  expect(g.problems.length === 0, g.problems.join('; '));
  await bar(page).getByTestId('menu-editor-close').click();
  expect((await bar(page).count()) === 0, 'the bar editor did not close');
  await openBar(page);
  expect((await siteJson(page)) === site, 'opening the bar editor changed the site');
  await shoot(page, `${PREFIX}-bar-editor-${w}.png`, page.getByTestId('canvas'));
  return `${n} links; ${g.size}`;
}

async function stepBarDrag(page) {
  const labels = await barLabels(page);
  await undoable(page, 'drag on the bar', () => drag(page, barRows(page).nth(0).getByTestId('menu-link-handle'), barRows(page).nth(2)));
  const now = await barLabels(page);
  expect(JSON.stringify(now) === JSON.stringify(moved(labels, 0, 2)), `order ${now.join(', ')}`);
  expect((await textOf(page, TOP)).includes(now.join(' ')), `bar: ${await textOf(page, TOP)}`);
  return now.join(', ');
}

async function stepRename(page) {
  const first = barRows(page).nth(0);
  await first.getByTestId('menu-editor-label').click();
  const input = first.getByTestId('menu-editor-input');
  await input.fill(LONG);
  expect(/too long|too wide/.test(await bar(page).getByTestId('menu-editor-warn').innerText()), 'no label warning');
  await input.press('Escape');
  expect((await first.getByTestId('menu-editor-input').count()) === 0, 'Escape left the label field open');
  await undoable(page, 'rename inline', async () => {
    await barRows(page).nth(0).getByTestId('menu-editor-label').click();
    await barRows(page).nth(0).getByTestId('menu-editor-input').fill('Beans');
    await barRows(page).nth(0).getByTestId('menu-editor-input').press('Enter');
  });
  expect((await barLabels(page))[0] === 'Beans', `first label ${(await barLabels(page))[0]}`);
  expect((await textOf(page, TOP)).includes('Beans'), `bar: ${await textOf(page, TOP)}`);
  return 'renamed to Beans; a too-long label warned and Escape cancelled it';
}

async function stepRemoveAdd(page) {
  const last = (await barLabels(page)).at(-1);
  await undoable(page, 'remove on the bar', () => barRows(page).last().getByTestId('menu-editor-remove').click());
  expect((await barRows(page).count()) === 5 && !(await barLabels(page)).includes(last), `${last} still listed`);
  await undoable(page, 'add a page on the bar', async () => {
    await bar(page).getByTestId('menu-editor-add').click();
    await bar(page).getByTestId('menu-editor-add-dest').selectOption({ label: 'FAQ' });
  });
  expect((await barLabels(page)).at(-1) === 'FAQ', `last ${(await barLabels(page)).at(-1)}`);
  expect((await textOf(page, TOP)).endsWith('FAQ'), `bar: ${await textOf(page, TOP)}`);
  return `${last} removed; FAQ added`;
}

async function stepLimit(page) {
  expect((await barRows(page).count()) === 6, 'not six links');
  const add = bar(page).getByTestId('menu-editor-add');
  expect(await add.isDisabled(), 'the bar adds a seventh link');
  const hint = await bar(page).getByTestId('menu-editor-add-hint').innerText();
  expect(/at most 6 links/.test(hint), `hint ${hint}`);
  await openPanel(page);
  expect(await panel(page).getByTestId('menu-add').isDisabled(), 'the panel adds a seventh link');
  expect(/at most 6 links/.test(await panel(page).getByTestId('menu-add-hint').innerText()), 'no limit message in the panel');
  return hint;
}

async function stepWebLink(page, w) {
  await openPanel(page);
  await panelRows(page).last().getByTestId('menu-link-remove').click();
  await settled(page);
  await panel(page).getByTestId('menu-add').click();
  await panel(page).getByTestId('menu-add-dest').selectOption('web');
  await panel(page).getByTestId('menu-add-url').fill('http://example.com');
  expect(await panel(page).getByTestId('menu-add-submit').isDisabled(), 'an http address can be added');
  expect((await panel(page).getByTestId('menu-add-warn').count()) === 1, 'no hint for an http address');
  await undoable(page, 'add a web link in the panel', async () => {
    await panel(page).getByTestId('menu-add-label').fill('Instagram');
    await panel(page).getByTestId('menu-add-url').fill(URL_OK);
    await panel(page).getByTestId('menu-add-submit').click();
  }, openPanel);
  const web = panelRows(page).last();
  expect((await web.getAttribute('data-web')) === 'true', 'the last row is not a web link');
  expect((await textOf(page, TOP)).endsWith('Instagram'), `bar: ${await textOf(page, TOP)}`);
  await shoot(page, `${PREFIX}-panel-edited-${w}.png`, panel(page).getByTestId('site-top-fields'));
  return 'http refused; Instagram added';
}

async function stepPanelDrag(page) {
  const labels = await panelLabels(page);
  await undoable(page, 'drag in the panel', () => drag(page, panelRows(page).nth(3).getByTestId('menu-link-handle'), panelRows(page).nth(0)), openPanel);
  const now = await panelLabels(page);
  expect(JSON.stringify(now) === JSON.stringify(moved(labels, 3, 0)), `order ${now.join(', ')}`);
  return now.join(', ');
}

async function stepKeys(page) {
  const labels = await panelLabels(page);
  const handle = () => panelRows(page).nth(0).getByTestId('menu-link-handle');
  await undoable(page, 'arrow key', async () => { await handle().focus(); await page.keyboard.press('ArrowDown'); }, openPanel);
  expect(JSON.stringify(await panelLabels(page)) === JSON.stringify(moved(labels, 0, 1)), `order ${(await panelLabels(page)).join(', ')}`);
  await panelRows(page).nth(1).getByTestId('menu-link-handle').focus();
  await page.keyboard.press('ArrowDown');
  await settled(page);
  const focused = await page.evaluate(() => document.activeElement?.closest('[data-testid=menu-link]')?.querySelector('.item-title')?.textContent);
  expect(focused === labels[0], `focus on ${focused}, not on the moved link`);
  await page.keyboard.press('ArrowUp');
  await settled(page);
  expect(JSON.stringify(await panelLabels(page)) === JSON.stringify(moved(labels, 0, 1)), 'ArrowUp did not move it back');
  return `${labels[0]} moved down twice and up once by keyboard`;
}

async function stepDetails(page) {
  const row = panelRows(page).nth(0);
  await row.getByTestId('menu-link-summary').click();
  const label = row.getByTestId('menu-link-label');
  const dest = row.getByTestId('menu-link-dest');
  expect((await label.count()) === 1 && (await dest.count()) === 1, 'the row did not open to its label and destination');
  await undoable(page, 'relabel in the panel', () => panelRows(page).nth(0).getByTestId('menu-link-label').fill('Our beans'), async (p) => {
    await openPanel(p);
    if ((await panelRows(p).nth(0).getByTestId('menu-link-label').count()) === 0) await panelRows(p).nth(0).getByTestId('menu-link-summary').click();
  });
  expect((await textOf(page, TOP)).includes('Our beans'), `bar: ${await textOf(page, TOP)}`);
  return `destination ${await dest.inputValue()}`;
}

async function stepFooterAndReload(page, w) {
  const labels = await panelLabels(page);
  await selectBlock(page, FOOTER);
  const footer = await textOf(page, FOOTER);
  expect(footer.includes(labels.join(' ')), `footer Shop column ${footer} does not mirror ${labels.join(', ')}`);
  const site = await siteJson(page);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  expect((await siteJson(page)) === site, 'the site changed on reload');
  if (w !== 1440) return 'mirrored; reload kept';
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
  await page.goto(`${url}/?w=${w}`, { waitUntil: 'load' });
  await settled(page);
  await step(`${w}: screenshots`, () => stepBefore(page, w));
  await step(`${w}: the bar editor opens beside the bar, unclipped`, () => stepOpen(page, w));
  await step(`${w}: drag a link on the bar`, () => stepBarDrag(page));
  if (w !== 820) {
    await step(`${w}: rename inline on the bar`, () => stepRename(page));
    await step(`${w}: remove a link and add a page on the bar`, () => stepRemoveAdd(page));
    await step(`${w}: six links at most`, () => stepLimit(page));
    await step(`${w}: add a web link in the panel`, () => stepWebLink(page, w));
    await step(`${w}: drag a link in the panel`, () => stepPanelDrag(page));
    await step(`${w}: move a link with the arrow keys`, () => stepKeys(page));
    await step(`${w}: a row opens to its label and destination`, () => stepDetails(page));
    await step(`${w}: the footer mirrors the menu; reload keeps it`, () => stepFooterAndReload(page, w));
  }
  await step(`${w}: no page or console errors`, async () => (expect(errors.length === 0, errors.join('\n')), 'clean'));
  await context.close();
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    for (const w of [1440, 820, 390]) await run(browser, server.url, w, step);
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-09-menu-editing: all ${results.length} steps passed` : `builder-09-menu-editing: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
