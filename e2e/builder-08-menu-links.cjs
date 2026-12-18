/**
 * Menu links to web addresses outside the site (backlog b of builder/08; docs/editor/site.md), on the starter at
 * 1440 and 390 px:
 *   1. With the menu bar selected, its Block tab's "Add link" offers a web address (R58 folded the separate "Add a
 *      web link" form into it); with the menu full (six links) it is disabled, and after a link is removed an https address adds a web link at the end of the menu, which shows
 *      on the canvas menu bar. The add is one undo step: undo gives back the identical site and layout, redo the edit.
 *   2. The form refuses an address that is not https; an edited web link with an invalid address is flagged and
 *      kept, and a relabel is one undo step.
 *   3. In Preview the web link, in the menu bar and in the footer's Shop column (which mirrors the menu), goes to
 *      that address in a new tab (target=_blank, rel=noopener).
 *   4. The menu survives a reload byte for byte, and the page verifies with 0 violations.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-08-final/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock, boxOf, verifyNow } = require('./editor-server.cjs');

useShots('builder-08-final');
const TOP = 'site-top';
const URL_OK = 'https://www.instagram.com/northbeans';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

const textOf = async (page, id) => (await boxOf(page, id).innerText()).replace(/\s+/g, ' ').trim();
const panel = (page) => page.getByTestId('site-panel');
const rows = (page) => panel(page).getByTestId('menu-link');

const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  site: localStorage.getItem('layout-editor:site'),
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height, el.textContent]),
}));

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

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
}

/** Remove a link of the menu (`at`: 'first' or 'last'). */
async function untick(page, at) {
  await rows(page)[at]().getByTestId('menu-link-remove').click();
  await settled(page);
}

/** A field in the last row, opening the row if it is closed. */
async function lastField(page, id) {
  const field = rows(page).last().getByTestId(id);
  if ((await field.count()) === 0) await rows(page).last().getByTestId('menu-link-summary').click();
  return field;
}

async function webForm(page, url) {
  await panel(page).getByTestId('menu-add').click();
  await panel(page).getByTestId('menu-add-dest').selectOption('web');
  await panel(page).getByTestId('menu-add-url').fill(url);
}

async function openMenu(page) {
  await selectBlock(page, TOP);
  await panelTab(page, 'block');
  await settled(page);
}

async function stepAdd(page, w) {
  await openMenu(page);
  expect(await panel(page).getByTestId('menu-add').isDisabled(), 'a seventh link can be added');
  await untick(page, 'last');
  await webForm(page, URL_OK);
  await panel(page).getByTestId('menu-add-label').fill('Instagram');
  await undoable(page, 'add web link', () => panel(page).getByTestId('menu-add-submit').click());
  const top = await textOf(page, TOP);
  expect(top.endsWith('Instagram'), `menu bar: ${top}`);
  const web = rows(page).last();
  expect((await web.getAttribute('data-web')) === 'true', 'the last row is not a web link');
  expect((await (await lastField(page, 'menu-link-url')).inputValue()) === URL_OK, 'address not shown');
  await shoot(page, `menu-links-editor-${w}.png`, panel(page));
  await shoot(page, `menu-links-canvas-${w}.png`, page.getByTestId('canvas'));
  return top;
}

async function stepInvalid(page) {
  await openMenu(page);
  await untick(page, 'first');
  await webForm(page, 'http://example.com');
  expect(await panel(page).getByTestId('menu-add-submit').isDisabled(), 'an http address can be added');
  expect((await panel(page).getByTestId('menu-add-warn').count()) === 1, 'no hint for an http address');
  await panel(page).getByTestId('menu-add-cancel').click();
  await press(page, false);
  await openMenu(page);
  const web = rows(page).last();
  await (await lastField(page, 'menu-link-url')).fill('instagram');
  await settled(page);
  expect((await web.getByTestId('menu-url-warn').count()) === 1, 'an invalid address is not flagged');
  expect((await textOf(page, TOP)).endsWith('Instagram'), 'the flagged link left the menu');
  await web.getByTestId('menu-link-url').fill(URL_OK);
  await settled(page);
  expect((await web.getByTestId('menu-url-warn').count()) === 0, 'flag left after fixing');
  await undoable(page, 'relabel web link', async () => (await lastField(page, 'menu-link-label')).fill('Follow us'));
  expect((await textOf(page, TOP)).endsWith('Follow us'), `relabel: ${await textOf(page, TOP)}`);
  return 'http refused; "instagram" flagged and kept; relabelled to Follow us';
}

async function stepPreview(page) {
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  const a = frame.locator('[data-block=site-top] a', { hasText: /^Follow us$/ });
  expect((await a.count()) === 1, 'no Follow us link in Preview');
  const [href, target, rel] = [await a.getAttribute('href'), await a.getAttribute('target'), await a.getAttribute('rel')];
  expect(href === URL_OK && target === '_blank' && /noopener/.test(rel ?? ''), `href ${href}, target ${target}, rel ${rel}`);
  const foot = frame.locator('[data-block=site-footer] a', { hasText: /^Follow us$/ });
  expect((await foot.getAttribute('href')) === URL_OK, 'the footer link has another address');
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-frame').waitFor({ state: 'detached' });
  return `${href} target=${target} rel=${rel}`;
}

async function stepReload(page) {
  const site = await page.evaluate(() => localStorage.getItem('layout-editor:site'));
  const text = await textOf(page, TOP);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  expect((await textOf(page, TOP)) === text, `menu after reload: ${await textOf(page, TOP)}`);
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
  await page.goto(`${url}/?w=${w}`, { waitUntil: 'load' });
  await settled(page);
  await step(`${w}: add a web link to the menu, one undo step`, () => stepAdd(page, w));
  await step(`${w}: invalid addresses are refused or flagged; relabel`, () => stepInvalid(page));
  await step(`${w}: Preview opens the address in a new tab`, () => stepPreview(page));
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
  console.log(failed.length === 0 ? `builder-08-menu-links: all ${results.length} steps passed` : `builder-08-menu-links: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
