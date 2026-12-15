/**
 * The starter site (G5, docs/editor/starter.md): a first visit opens a coffee roaster's shop site instead of
 * the engine explainer (R27 added the ecommerce pages). Checks:
 *   1. Empty storage opens Home of "Fernwood Coffee": eleven pages (Home, Shop, a product, Gifts, Coffee
 *      club, Brewing guide, About, Contact, FAQ, Shipping & returns, Thank you), the site's menu bar on top with a
 *      link per page a shopper browses (MENU) and its footer at the bottom.
 *   2. Every page lays out, verifies with 0 violations, passes the independent colour check (theme-check/) at
 *      390, 820 and 1440 px, and draws only subject scenes (cup, beans, bags, shopfront).
 *   3. The pictures are the same in a new browser (seeded), and follow their section's colour: a picture in an
 *      accent section and in a soft section carry that tone.
 *   4. `?sample=engine` on empty storage still opens the engine explainer, with no site top.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-starter/.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');
const { startEditor, stepper, expect, settled, useShots, laidOut, outlineIds, verifyNow } = require('./editor-server.cjs');
const { loadThemes, checkPage } = require('./theme-check/check.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-starter');
useShots('builder-07-starter');
const shot = (page, name) => page.screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });
const PAGES = ['Home', 'Shop', 'Ridge single origin', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact', 'FAQ', 'Shipping & returns', 'Thank you'];
const MENU = ['Shop', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact'];
const SUBJECTS = ['cup', 'beans', 'bags', 'shopfront'];
const WIDTHS = [390, 820, 1440];

const pictures = (page) => page.locator('[data-testid=page] svg.lp-pic').evaluateAll((els) => Object.fromEntries(els
  .map((el) => [el.closest('[data-block]').dataset.block, { html: el.outerHTML, scene: el.dataset.scene, tone: el.dataset.tone }])));
const summary = (r) => r.violations.slice(0, 4).map((v) => `${v.kind} ${v.selector} ${v.detail}`).join('; ');

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
}

async function openPage(page, name) {
  await page.getByTestId('page-item').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).click();
  await settled(page);
  await laidOut(page, (await outlineIds(page)).length);
}

async function fresh(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await laidOut(page, (await outlineIds(page)).length);
  return { context, page, errors };
}

async function stepFirstVisit(page) {
  const names = await page.getByTestId('page-item').allInnerTexts();
  expect(JSON.stringify(names.map((n) => n.trim())) === JSON.stringify(PAGES), `pages ${names.join(', ')}`);
  expect((await page.getByTestId('page-title').inputValue()) === 'Home', 'Home is not open');
  const name = await page.getByTestId('site-name').innerText();
  expect(name.trim() === 'Fernwood Coffee', `site name ${name}`);
  const ids = await outlineIds(page);
  expect(ids[0] === 'site-top' && ids[ids.length - 1] === 'site-footer', `ends ${ids[0]} .. ${ids[ids.length - 1]}`);
  const links = await page.locator('[data-block=site-top]').first().innerText();
  for (const p of MENU) expect(links.includes(p), `menu has no "${p}": ${links}`);
  await shot(page, 'home-1315.png');
  return `${names.length} pages, ${ids.length} blocks on Home`;
}

async function stepPages(page, themes) {
  const out = [];
  for (const name of PAGES) {
    await openPage(page, name);
    const verified = await verifyNow(page);
    expect(/Verified: 0 violations/.test(verified), `${name}: ${verified}`);
    await page.keyboard.press('Escape');
    const pics = await pictures(page);
    for (const [id, p] of Object.entries(pics)) expect(SUBJECTS.includes(p.scene), `${name} ${id} scene ${p.scene}`);
    for (const w of WIDTHS) {
      await setWidth(page, w);
      await page.mouse.move(2, 2);
      const r = await checkPage(page, themes);
      expect(r.ok, `${name} at ${w} px: ${summary(r)}`);
    }
    await setWidth(page, 1315);
    await shot(page, `${name.toLowerCase().replace(/[^a-z]+/g, '-')}-1315.png`);
    out.push(`${name} ${Object.keys(pics).length} pictures`);
  }
  await openPage(page, 'Home');
  await setWidth(page, 390);
  await shot(page, 'home-390.png');
  await setWidth(page, 1315);
  return out.join(', ');
}

async function stepSeeded(browser, url, page) {
  const mine = await pictures(page);
  const other = await fresh(browser, url);
  try {
    const theirs = await pictures(other.page);
    expect(Object.keys(mine).length > 0, 'no pictures on Home');
    for (const [id, p] of Object.entries(mine)) expect(theirs[id]?.html === p.html, `${id} differs in a new browser`);
    expect(other.errors.length === 0, other.errors.join('\n'));
  } finally {
    await other.context.close();
  }
  expect(mine['home-cup'].tone === 'soft', `home-cup tone ${mine['home-cup'].tone}`);
  expect(mine['home-shop'].tone === 'accent', `home-shop tone ${mine['home-shop'].tone}`);
  const sky = (html) => /<rect [^>]*fill="(#[0-9a-f]{6})"/.exec(html)?.[1];
  expect(sky(mine['home-cup'].html) !== sky(mine['home-shop'].html), 'soft and accent pictures share a sky');
  return `${Object.keys(mine).length} Home pictures identical in a new browser; soft and accent sections draw different skies`;
}

async function stepEngine(browser, url) {
  const { context, page, errors } = await fresh(browser, `${url}?sample=engine&w=1315`);
  try {
    const names = await page.getByTestId('page-item').allInnerTexts();
    expect(names.length === 1 && names[0].trim() === 'Sample page', `pages ${names.join(', ')}`);
    expect(!(await outlineIds(page)).includes('site-top'), 'the engine sample has a site top');
    expect(errors.length === 0, errors.join('\n'));
  } finally {
    await context.close();
  }
  return 'one "Sample page", no site top';
}

async function main() {
  const { results, step } = stepper();
  mkdirSync(SHOTS, { recursive: true });
  const editor = await startEditor();
  const browser = await chromium.launch();
  const url = `${editor.url}/?w=1315&all=1`;
  try {
    const { context, page, errors } = await fresh(browser, url);
    const themes = loadThemes();
    await step('a first visit opens the starter site on Home', () => stepFirstVisit(page));
    await step('every page verifies, passes the colour check and draws subject scenes', () => stepPages(page, themes));
    await step('pictures are seeded and follow their section colour', () => stepSeeded(browser, url, page));
    await step('?sample=engine still opens the engine explainer', () => stepEngine(browser, editor.url));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
    await context.close();
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
