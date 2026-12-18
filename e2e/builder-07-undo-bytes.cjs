/**
 * Undo restores storage byte for byte (docs/editor/grid.md "Live drag", "Undo"): after any one edit and one undo,
 * every stored page, the page index and the site are the exact bytes they were before the edit, Look (`theme`)
 * included.
 *
 *   node e2e/builder-07-undo-bytes.cjs          (UNDO_ONLY=<words> runs only the edits whose name has them)
 *
 * On a fresh Home (the starter site, Look: Letter) at 1440, each edit kind in turn: moving a block by drag and by
 * Alt+↓, resizing by the corner, dragging a row gap, adding a block from the Add tab, typing into a block, deleting
 * a block, the Look, the density, the composition, the proportion, a section colour, "Try another layout", a
 * question and a section added to the Contact form, renaming the page, Back to top, a footer social link, tagline and
 * arrangement (R45) and the site name. Each must change what is stored, and one undo must give the stored bytes
 * back. Only the once-only hint flags (`*-seen`, first steps) are left out: they record what the user has seen, not the page.
 * No page error and no console error is allowed.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, boxOf, selectBlock, panelTab, laidOut, outlineIds } = require('./editor-server.cjs');
const { fresh, saved, undo, hold } = require('./live-drag-helpers.cjs');
const { openPicker } = require('./variants-picker.cjs');

/** Every stored key and its exact text, less the hint flags. */
const raw = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => !/-seen$|first-steps$/.test(k)).sort()
  .map((k) => `${k}=${localStorage.getItem(k)}`));

/** The first stored key whose text differs, and where. */
function firstDiff(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    const [x = '', y = ''] = [a[i], b[i]];
    let at = 0;
    while (at < x.length && x[at] === y[at]) at++;
    return `${x.split('=')[0] || y.split('=')[0]} at ${at}: "${x.slice(at, at + 60)}" vs "${y.slice(at, at + 60)}"`;
  }
  return 'none';
}

async function dragCorner(page) {
  await selectBlock(page, 'home-hero');
  const h = await page.getByTestId('resize-corner').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2 - 120, h.y + h.height / 2, { steps: 8 });
  await page.waitForTimeout(400);
  await page.mouse.up();
}

async function dragGap(page) {
  const hit = page.locator('[data-testid=gap-hit][data-role=rowGap]').first();
  await hit.scrollIntoViewIfNeeded();
  const box = await hit.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 120));
  const handle = page.locator(`[data-testid=gap-handle][data-key="${await hit.getAttribute('data-key')}"]`);
  await handle.waitFor({ timeout: 2_000 });
  const at = await handle.boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2 + 14, { steps: 12 });
  await page.waitForTimeout(600);
  await page.mouse.up();
}

async function dragAdd(page) {
  await panelTab(page, 'add');
  const source = await page.getByTestId('add-text').boundingBox();
  await boxOf(page, 'home-banner').scrollIntoViewIfNeeded();
  const to = await boxOf(page, 'home-week').boundingBox();
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 3, { steps: 16 });
  await page.waitForTimeout(600);
  for (const dx of [2, 4]) await page.mouse.move(to.x + to.width / 2 + dx, to.y + 3);
  await page.mouse.up();
}

async function type(page) {
  await selectBlock(page, 'home-where');
  await boxOf(page, 'home-where').click();
  await page.getByTestId('inline-editor').fill('Open every day from 8.');
  await page.keyboard.press('Escape');
}

async function styleClick(page, id) {
  await panelTab(page, 'style');
  await page.getByTestId(id).click();
}

/** Contact, with its form's fields in the Block tab; opening a page is not an edit, so it comes before the bytes. */
async function openContact(page) {
  await page.getByTestId('page-item').filter({ hasText: /^\s*Contact\s*$/ }).click();
  await settled(page);
  await laidOut(page, (await outlineIds(page)).length);
  await selectBlock(page, 'contact-form');
  await panelTab(page, 'block');
}

async function openFooter(page) {
  await selectBlock(page, 'site-footer');
  await panelTab(page, 'block');
}

async function openMenu(page) {
  await selectBlock(page, 'site-top');
  await panelTab(page, 'block');
}

async function tryAnother(page) {
  await openPicker(page, 'home-week');
  await page.locator('[data-testid=variant-option]:not([data-current])').first().click();
  await page.getByTestId('layout-picker').waitFor({ state: 'detached' });
}

const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20"/></svg>';

const EDITS = [
  ['move a block by drag', async (page) => {
    await hold(page, 'home-ridge', 'home-house-pic');
    await page.waitForTimeout(600);
    await page.mouse.up();
  }],
  ['move a block by Alt+↓', async (page) => {
    await selectBlock(page, 'home-banner');
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await page.keyboard.press('Alt+ArrowDown');
  }],
  ['resize a block by its corner', dragCorner],
  ['drag a row gap', dragGap],
  ['add a block from the Add tab', dragAdd],
  ['type into a block', type],
  ['delete a block', async (page) => {
    await selectBlock(page, 'home-quote');
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await page.keyboard.press('Delete');
  }],
  ['change the Look', (page) => styleClick(page, 'look-classic')],
  ['change the density', (page) => styleClick(page, 'density-roomy')],
  ['change the composition', (page) => styleClick(page, 'composition-lively')],
  ['change the proportion', (page) => styleClick(page, 'proportion-minor-third')],
  ['colour a section', async (page) => {
    await selectBlock(page, 'home-week');
    const on = (await page.getByTestId('swatch-inverse').getAttribute('aria-checked')) === 'true';
    await page.getByTestId(on ? 'swatch-soft' : 'swatch-inverse').click();
  }],
  ['try another layout', tryAnother],
  ['add a form section', (page) => page.getByTestId('add-section').click(), openContact],
  ['rename the page', (page) => page.getByTestId('page-title').fill('Welcome')],
  ['add a question to a form', (page) => page.getByTestId('add-field').click(), openContact],
  ['turn on Back to top', async (page) => {
    await panelTab(page, 'style');
    await page.getByTestId('site-back-to-top').selectOption('label');
  }],
  ['add a footer social link', (page) => page.getByTestId('social-add').selectOption('tiktok'), openFooter],
  ['edit the footer tagline', (page) => page.getByTestId('site-footer-tagline').fill('Roasted by the mill since 1921'), openFooter],
  ['pick a footer arrangement', (page) => page.locator('[data-testid=footer-style][data-arrangement=centred]').click(), openFooter],
  ['pick a menu bar arrangement', (page) => page.locator('[data-testid=navbar-style][data-arrangement=split]').click(), openMenu],
  ['remove a page from the menu', (page) => page.getByTestId('site-panel').locator('[data-testid=menu-link][data-page=about]').getByTestId('menu-link-remove').click(), openMenu],
  ['show the logo in the menu bar', (page) => page.getByTestId('logo-top').check(), openMenu],
  ['upload a logo', async (page) => {
    await page.getByTestId('logo-file').setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(LOGO_SVG) });
    await page.waitForFunction(() => /svg\+xml/.test(localStorage.getItem('layout-editor:site') ?? ''));
  }, openMenu],
  ['rename the site', (page) => styleClick(page, 'site-name-input').then(() => page.getByTestId('site-name-input').fill('Fernwood & Co'))],
];

async function undoesToBytes(page, url, edit, setup) {
  await fresh(page, url, 1440);
  if (setup) await setup(page);
  await saved(page).catch(() => undefined);
  const before = await raw(page);
  expect(before.some((l) => l.startsWith('layout-editor:page:home=') && l.includes('"theme":"letter"')), 'the starter Home is not stored with Look: Letter');
  await edit(page);
  await settled(page);
  await saved(page);
  const after = await raw(page);
  expect(firstDiff(before, after) !== 'none', 'the edit stored nothing');
  await undo(page);
  const back = await raw(page);
  expect(firstDiff(before, back) === 'none', `undo did not restore the stored bytes: ${firstDiff(before, back)}`);
  return `stored ${firstDiff(before, after).split(' ')[0]} changed; undo gave back all ${before.length} keys byte for byte`;
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  try {
    for (const [name, edit, setup] of EDITS.filter(([n]) => !process.env.UNDO_ONLY || n.includes(process.env.UNDO_ONLY))) await step(`${name}: undo restores the stored bytes`, () => undoesToBytes(page, server.url, edit, setup));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
      return 'none';
    });
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
