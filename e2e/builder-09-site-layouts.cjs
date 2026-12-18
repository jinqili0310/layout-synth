/**
 * "Try another layout" for the top and the bottom of every page (R59, builder/09; docs/editor/site.md), on the
 * starter's Home at 1440:
 *   1. The menu bar offers its six arrangements, the current one ("In a row") first and marked, the others each
 *      with 0 violations; the footer offers its three.
 *   2. Hovering an option previews it on the canvas; picking one sets the same value as the Site panel's chooser,
 *      which then marks it, and the canvas draws it. It is one undo step back to the identical site and layout.
 *   3. Cancel leaves the site untouched.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-09-menu-editing/;
 * MENU_SHOTS=before names them as the "before" set.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock } = require('./editor-server.cjs');
const { openPicker, options, previewed, stored } = require('./variants-picker.cjs');

useShots('builder-09-menu-editing');
const PREFIX = process.env.MENU_SHOTS === 'before' ? 'before' : 'after';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const TOP = 'site-top';
const FOOTER = 'site-footer';

const siteJson = (page) => page.evaluate(() => localStorage.getItem('layout-editor:site'));
/** The site, the stored page and how the canvas draws the block (selected first, so it is scrolled into view). */
async function fingerprint(page, id) {
  await selectBlock(page, id);
  await settled(page);
  return JSON.stringify({ site: await siteJson(page), page: await stored(page), block: await blockHtml(page, id) });
}
const option = (page, label) => page.locator(`[data-testid=variant-option][data-label="${label}"]`);
/** How the canvas draws a block: each mark's attributes, sorted (React may reorder them), and its text. */
const blockHtml = (page, id) => page.locator(`[data-testid=page] .lp-box[data-block="${id}"]`).evaluate((box) => JSON.stringify([box, ...box.querySelectorAll('*')]
  .map((el) => [el.tagName, ...[...el.attributes].map((a) => `${a.name}=${a.value}`).sort(), el.children.length === 0 ? el.textContent : ''])));

async function chosen(page, chooser) {
  await selectBlock(page, chooser === 'navbar-style' ? TOP : FOOTER);
  await panelTab(page, 'block');
  return page.locator(`[data-testid=${chooser}][aria-checked=true]`).getAttribute('data-arrangement');
}

async function undo(page) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(`${MOD}+z`);
  await settled(page);
}

async function stepList(page, block, expected) {
  const list = await openPicker(page, block);
  await shoot(page, `${PREFIX}-try-another-${block}.png`, page.getByTestId('layout-picker'));
  await page.getByTestId('variant-cancel').click();
  await page.getByTestId('layout-picker').waitFor({ state: 'detached' });
  const labels = list.map((o) => o.label);
  expect(list.length === expected.length, `${list.length} options: ${labels.join(', ')}`);
  expect(JSON.stringify(labels) === JSON.stringify(expected), `labels ${labels.join(', ')}`);
  expect(list[0]?.current && list.slice(1).every((o) => !o.current), 'the first option is not the only current one');
  const bad = list.slice(1).filter((o) => o.violations !== 0);
  expect(bad.length === 0, `violations in ${bad.map((o) => o.label).join(', ')}`);
  return labels.join(', ');
}

async function stepPick(page, block, label, chooser, arrangement) {
  await settled(page);
  const before = await fingerprint(page, block);
  const drawn = await blockHtml(page, block);
  await openPicker(page, block);
  const picked = (await options(page)).find((o) => o.label === label);
  expect(picked, `no option ${label}`);
  await option(page, label).hover();
  await previewed(page, picked);
  await option(page, label).click();
  await page.getByTestId('layout-picker').waitFor({ state: 'detached' });
  await selectBlock(page, block);
  await settled(page);
  expect((await blockHtml(page, block)) !== drawn, 'the canvas still draws the old arrangement');
  const now = await chosen(page, chooser);
  expect(now === arrangement, `the Site panel marks ${now}, not ${arrangement}`);
  await shoot(page, `${PREFIX}-picked-${block}.png`, page.getByTestId('canvas'));
  await undo(page);
  expect((await fingerprint(page, block)) === before, 'undo did not restore the identical site and layout');
  return `${label} set ${chooser} to ${arrangement}; undo restored`;
}

async function stepCancel(page) {
  const site = await siteJson(page);
  await openPicker(page, TOP);
  await page.getByTestId('variant-option').nth(2).hover();
  await page.getByTestId('variant-cancel').click();
  await page.getByTestId('layout-picker').waitFor({ state: 'detached' });
  await settled(page);
  expect((await siteJson(page)) === site, 'cancel changed the site');
  return 'unchanged';
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  try {
    await page.goto(`${server.url}/?w=1440`, { waitUntil: 'load' });
    await settled(page);
    await step('the menu bar offers its six arrangements', () => stepList(page, TOP, ['In a row', 'Links right', 'Links centred', 'Centred', 'With a button', 'Compact']));
    await step('the footer offers its three arrangements', () => stepList(page, FOOTER, ['Columns', 'Centred', 'One row']));
    await step('picking a menu bar sets the Site panel’s chooser; undo is identical', () => stepPick(page, TOP, 'Centred', 'navbar-style', 'centred'));
    await step('picking a footer sets the Site panel’s chooser; undo is identical', () => stepPick(page, FOOTER, 'One row', 'footer-style', 'row'));
    await step('cancel leaves the site untouched', () => stepCancel(page));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
      return 'clean';
    });
  } finally {
    await context.close();
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-09-site-layouts: all ${results.length} steps passed` : `builder-09-site-layouts: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
