/**
 * Insets (R49, SPEC 3.8, docs/editor/spacing.md "Insets"). On the starter site, measured on the canvas in page
 * pixels (e2e/inset-measure.cjs):
 *   1. At 1440, 820, 390 and 320, in the Classic and Letter looks, on Home, a product page, Gifts and Thank you:
 *      every section band keeps the tier's inset above and below its content, a moving banner's text keeps it from
 *      both ends of its strip, cards keep it on all four sides, the page keeps it at its sides and top, and buttons
 *      keep one em at their sides and a quarter line above and below.
 *   2. Every look, on Home at 1440 and 390: the same.
 *   3. Tight spacing at 390 and 1440 stops at the floors (the ladder says so) and verifies with 0 violations.
 *   4. A page you don't edit is saved byte-identically across a reload; so is a tight one.
 * The inset is 16, 20 and 24 px (or more) for 4, 8 and 12 columns. Screenshots go to
 * docs/layout/e2e-screenshots/builder-07-spacing/, named after SPACING_TAG ("after" by default; "before" when this
 * script is pointed at older code).
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, verifyNow } = require('./editor-server.cjs');
const { readInsets } = require('./inset-measure.cjs');

useShots('builder-07-spacing');
const TAG = process.env.SPACING_TAG || 'after';
const WIDTHS = [1440, 820, 390, 320];
const INSET = { 1440: 24, 820: 20, 390: 16, 320: 16 };
const PAGES = ['Home', 'Ridge single origin', 'Gifts', 'Thank you'];
const saved = (page) => page.evaluate(() => Object.keys(localStorage).sort().map((k) => `${k}=${localStorage.getItem(k)}`).join('\n'));

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await page.waitForFunction((width) => document.querySelector('[data-testid=page]')?.getAttribute('data-width') === String(width), w);
  await settled(page);
}

async function openPage(page, title) {
  await page.getByTestId('page-item').filter({ hasText: new RegExp(`^\\s*${title}\\s*$`) }).first().click();
  await page.waitForFunction((t) => document.querySelector('[data-testid=page-title]')?.value === t, title);
  await settled(page);
}

async function pickLook(page, id) {
  await panelTab(page, 'style');
  await page.getByTestId(`look-${id}`).click();
  await settled(page);
}

/** The surfaces closer to their content than SPEC 3.8 allows at w, as "kind id side=value" strings. */
function tight(insets, w) {
  const inset = INSET[w];
  const least = { band: inset, banner: inset, card: inset, page: inset };
  const out = [];
  for (const s of insets) {
    for (const side of ['left', 'right', 'top', 'bottom']) {
      if (s[side] === undefined) continue;
      const min = s.kind === 'button' ? (side === 'left' || side === 'right' ? 15 : 6) : least[s.kind];
      if (s.kind === 'banner' && (side === 'top' || side === 'bottom')) continue;
      if (min !== undefined && s[side] < min - 0.5) out.push(`${s.kind} ${s.id} ${side}=${s[side]} < ${min}`);
    }
  }
  return out;
}

async function measurePages(page, look, pages, widths) {
  await pickLook(page, look);
  const found = [];
  let surfaces = 0;
  for (const title of pages) {
    await openPage(page, title);
    for (const w of widths) {
      await setWidth(page, w);
      const insets = await page.evaluate(readInsets);
      surfaces += insets.length;
      found.push(...tight(insets, w).map((t) => `${look} ${title} ${w}: ${t}`));
    }
  }
  expect(found.length === 0, `${found.length} tight edges: ${found.slice(0, 6).join('; ')}`);
  return `${surfaces} surface measurements`;
}

async function stepShots(page) {
  await pickLook(page, 'letter');
  await openPage(page, 'Home');
  for (const w of [1440, 820, 390]) {
    await setWidth(page, w);
    await shoot(page, `${TAG}-home-letter-${w}.png`);
  }
}

async function stepTight(page) {
  await pickLook(page, 'classic');
  await openPage(page, 'Home');
  await panelTab(page, 'style');
  await page.getByTestId('density-tight').click();
  await settled(page);
  const notes = [];
  for (const w of [390, 1440]) {
    await setWidth(page, w);
    const margin = Number(await page.getByTestId('ladder-margin').getAttribute('data-value'));
    const section = Number(await page.getByTestId('ladder-sectionGap').getAttribute('data-value'));
    expect(margin >= INSET[w], `tight margin at ${w} is ${margin} px, below ${INSET[w]}`);
    expect(section >= 2 * INSET[w], `tight section gap at ${w} is ${section} px, below ${2 * INSET[w]}`);
    const found = tight(await page.evaluate(readInsets), w);
    expect(found.length === 0, `tight edges at ${w}: ${found.slice(0, 4).join('; ')}`);
    if (await page.getByTestId('ladder-margin-floor').count()) notes.push(await page.getByTestId('ladder-margin-floor').innerText());
    if (w === 390) await shoot(page, `${TAG}-home-tight-390.png`);
  }
  const verified = await verifyNow(page);
  await page.keyboard.press('Escape');
  expect(/Verified: 0 violations/.test(verified), verified);
  expect(notes.length > 0, 'the ladder does not say where the margin stops at its floor');
  return notes[0];
}

async function stepBytes(page, url) {
  const before = await saved(page);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  const after = await saved(page);
  expect(before === after, 'a reload rewrote the saved site');
  expect(/"density":"tight"/.test(after), 'the tight page lost its density');
  return `${after.length} bytes, unchanged`;
}

async function main() {
  const { results, step } = stepper();
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await page.goto(`${editor.url}?w=1440`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    const untouched = await saved(page);
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    await step('an unedited site is saved byte-identically', async () => expect(untouched === await saved(page), 'a reload rewrote the site'));
    await step('screenshots: Home in Letter at 1440, 820 and 390', () => stepShots(page));
    for (const look of ['classic', 'letter']) {
      await step(`${look}: every surface keeps its inset on four pages at 1440, 820, 390 and 320`, () => measurePages(page, look, PAGES, WIDTHS));
    }
    const looks = await page.locator('[data-testid^=look-]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(5)).filter((id) => !/custom|colour|^fonts-/.test(id)));
    await step(`every look (${looks.length}): Home keeps its insets at 1440 and 390`, async () => {
      for (const look of looks) await measurePages(page, look, ['Home'], [1440, 390]);
      return looks.join(', ');
    });
    await step('tight spacing stops at the floors and verifies with 0 violations', () => stepTight(page));
    await step('a tight page is saved byte-identically across a reload', () => stepBytes(page));
    await step('no page or console errors', async () => expect(errors.length === 0, errors.join('\n')));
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
