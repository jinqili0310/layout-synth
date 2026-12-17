/**
 * Composition (G3, SPEC 2.5 and 2.8, docs/editor/composition.md). Checks:
 *   1. Beside acceptance: at 1440 and 820 px every block the starter puts beside the one before it is drawn in
 *      the same row, on every page (the About beans picture and its list, the Home hero and its cup included).
 *   2. Home opens with a hero whose title is set in the display font, with its cup beside it.
 *   3. Style → Composition: Daring runs pictures to the page edge and cuts them on a slant, Lively and Calm do
 *      not; each choice is one undo step and verifies with 0 violations.
 *   4. An image's own "Run to the page edge" and "Slanted edge" (Block tab) draw at 1440 and verify.
 *   5. "Try another layout" in the section bar changes only that section's rows, the same way every time, and
 *      undoes in one step.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-composition/.
 * SHOT_PREFIX names the screenshots of step 1 (default "after"; "before" when run against the old site).
 */
const { chromium } = require('playwright');
const { scrollTo } = require('./section-reading.cjs');
const { startEditor, stepper, expect, settled, useShots, shoot, laidOut, outlineIds, verifyNow, panelTab, selectBlock } = require('./editor-server.cjs');
const { pickFirstOther } = require('./variants-picker.cjs');

useShots('builder-07-composition');
const PREFIX = process.env.SHOT_PREFIX ?? 'after';
const PAGES = ['Home', 'Shop', 'Ridge single origin', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact', 'FAQ', 'Shipping & returns', 'Thank you'];
const SHOWN = ['Home', 'About', 'Gifts', 'Ridge single origin'];
const slug = (name) => name.toLowerCase().replace(/[^a-z]+/g, '-');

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

/** The open page's stored blocks, from the editor's own storage. */
const storedBlocks = (page) => page.evaluate(() => {
  const index = JSON.parse(localStorage.getItem('layout-editor:index') ?? '{}');
  return JSON.parse(localStorage.getItem(`layout-editor:page:${index.current}`) ?? '{}').blocks ?? [];
});

/** Each block's drawn rectangle in canvas coordinates; the canvas draws only what is near the view, so it scrolls. */
async function rects(page) {
  const canvas = page.getByTestId('canvas');
  const { height, client, start } = await canvas.evaluate((el) => ({ height: el.scrollHeight, client: el.clientHeight, start: el.scrollTop }));
  const all = {};
  for (let top = 0; ; top += Math.max(200, client - 200)) {
    await scrollTo(page, top);
    Object.assign(all, await page.evaluate(() => {
      const el = document.querySelector('[data-testid=canvas]');
      const base = el.getBoundingClientRect().top - el.scrollTop;
      return Object.fromEntries([...document.querySelectorAll('[data-testid=page] .lp-box[data-block]')].map((box) => {
        const r = box.getBoundingClientRect();
        // Rounded to 0.01 px: the scroll offsets add float noise far below a pixel.
        const q = (v) => Math.round(v * 100) / 100;
        return [box.dataset.block, { top: q(r.top - base), bottom: q(r.bottom - base), left: q(r.left), right: q(r.right) }];
      }));
    }));
    if (top + client >= height) break;
  }
  await scrollTo(page, start);
  return all;
}

const sameRow = (a, b) => a.top < b.bottom - 1 && b.top < a.bottom - 1 && a.right <= b.left + 1;

async function stepBeside(page) {
  let pairs = 0;
  const stacked = [];
  for (const name of PAGES) {
    await openPage(page, name);
    const blocks = await storedBlocks(page);
    for (const w of [1440, 820]) {
      await setWidth(page, w);
      const drawn = await rects(page);
      blocks.forEach((b, i) => {
        if (b.beside !== true || i === 0) return;
        const before = blocks[i - 1].id;
        pairs++;
        expect(drawn[before] && drawn[b.id], `${name} ${w}: ${before} or ${b.id} is not drawn`);
        if (!sameRow(drawn[before], drawn[b.id])) stacked.push(`${name} ${w}: ${before} + ${b.id}`);
      });
      if (SHOWN.includes(name)) await shoot(page, `${PREFIX}-${slug(name)}-${w}.png`);
    }
  }
  if (stacked.length > 0) console.log(`    stacked:\n      ${stacked.join('\n      ')}`);
  expect(stacked.length === 0, `${stacked.length} of ${pairs} pairs stacked`);
  return `${pairs} pairs side by side`;
}

async function stepHero(page) {
  await openPage(page, 'Home');
  await setWidth(page, 1440);
  const hero = page.locator('[data-testid=page] .lp-box[data-block=home-hero]');
  expect(await hero.locator('.lc-hero-title').count() > 0, 'no hero title');
  const family = await hero.locator('.lc-hero-title').first().evaluate((el) => getComputedStyle(el).fontFamily);
  const body = await hero.locator('.lc-hero-text').first().evaluate((el) => getComputedStyle(el).fontFamily);
  expect(family !== body, `hero title and text share ${family}`);
  expect(await hero.locator('.lc-button').count() === 2, 'hero has not two buttons');
  const drawn = await rects(page);
  expect(sameRow(drawn['home-hero'], drawn['home-cup']), 'hero and cup stacked');
  await shoot(page, 'hero-1440.png');
  return `title in ${family.split(',')[0]}, text in ${body.split(',')[0]}`;
}

const decor = (page) => page.locator('[data-testid=page] .lp-box[data-kind=image]').evaluateAll((els) => ({
  bleed: els.filter((el) => el.classList.contains('lp-bleed')).length,
  slant: els.filter((el) => el.classList.contains('lp-slant')).length,
}));

async function compose(page, key) {
  await panelTab(page, 'style');
  await page.getByTestId(`composition-${key}`).click();
  await settled(page);
  expect((await page.getByTestId(`composition-${key}`).getAttribute('aria-checked')) === 'true', `${key} not chosen`);
}

async function stepComposition(page) {
  await openPage(page, 'About');
  await setWidth(page, 1440);
  expect(JSON.stringify(await decor(page)) === '{"bleed":0,"slant":0}', 'calm draws bleed or slant');
  await compose(page, 'daring');
  const daring = await decor(page);
  expect(daring.slant > 0, `daring ${JSON.stringify(daring)}`);
  expect(/Verified: 0 violations/.test(await verifyNow(page)), 'daring does not verify');
  await page.keyboard.press('Escape');
  await shoot(page, 'about-daring-1440.png');
  await setWidth(page, 390);
  expect(JSON.stringify(await decor(page)) === '{"bleed":0,"slant":0}', 'daring decorates on a phone');
  await setWidth(page, 1440);
  await page.mouse.click(2, 300);
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
  expect(JSON.stringify(await decor(page)) === '{"bleed":0,"slant":0}', 'undo left decoration');
  await compose(page, 'lively');
  const lively = await decor(page);
  expect(lively.slant === 0 && lively.bleed === 0, `lively ${JSON.stringify(lively)}`);
  expect(/Verified: 0 violations/.test(await verifyNow(page)), 'lively does not verify');
  await page.keyboard.press('Escape');
  await compose(page, 'calm');
  return `daring ${daring.bleed} bleed, ${daring.slant} slanted at 1440, none at 390; undo one step`;
}

async function stepImageDecor(page) {
  await openPage(page, 'About');
  await setWidth(page, 1440);
  await selectBlock(page, 'about-shop');
  await panelTab(page, 'block');
  await page.getByTestId('image-bleed-on').click();
  await settled(page);
  await page.getByTestId('image-slant-on').click();
  await settled(page);
  const shop = page.locator('[data-testid=page] .lp-box[data-block=about-shop]');
  const cls = await shop.getAttribute('class');
  expect(/lp-bleed/.test(cls) && /lp-slant/.test(cls), `about-shop ${cls}`);
  const drawn = await rects(page);
  const others = Object.entries(drawn).filter(([id]) => id !== 'about-shop').map(([, r]) => r);
  const left = Math.min(...others.map((r) => r.left));
  const right = Math.max(...others.map((r) => r.right));
  const shopRect = drawn['about-shop'];
  expect(shopRect.left < left - 8 && shopRect.right > right + 8, `bleed ${JSON.stringify(shopRect)} inside content ${left}..${right}`);
  expect(/Verified: 0 violations/.test(await verifyNow(page)), 'bleed and slant do not verify');
  await page.keyboard.press('Escape');
  await shoot(page, 'image-bleed-slant-1440.png');
  await selectBlock(page, 'about-shop');
  await panelTab(page, 'block');
  await page.getByTestId('image-bleed-page').click();
  await page.getByTestId('image-slant-page').click();
  await settled(page);
  return 'edge to edge and slanted; 0 violations';
}

async function another(page) {
  await pickFirstOther(page);
  return rects(page);
}

async function stepSectionAnother(page) {
  await openPage(page, 'Home');
  await setWidth(page, 1440);
  await selectBlock(page, 'home-why');
  const ids = ['home-why', 'home-fresh', 'home-farms', 'home-quote'];
  const before = await rects(page);
  const first = await another(page);
  const others = Object.keys(before).filter((id) => !ids.includes(id) && !id.startsWith('site-') && first[id]);
  const above = others.filter((id) => before[id].bottom <= before['home-why'].top);
  for (const id of above) expect(JSON.stringify(first[id]) === JSON.stringify(before[id]), `${id} above the section moved`);
  expect(ids.some((id) => JSON.stringify(first[id]) !== JSON.stringify(before[id])), 'the section did not change');
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
  expect(JSON.stringify(await rects(page)) === JSON.stringify(before), 'undo did not restore the layout');
  const again = await another(page);
  expect(JSON.stringify(again) === JSON.stringify(first), 'try another is not deterministic');
  expect(/Verified: 0 violations/.test(await verifyNow(page)), 'section variant does not verify');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
  return `${above.length} blocks above unchanged; same result twice; undo restores`;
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
    await page.goto(`${editor.url}/?w=1440`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await laidOut(page, (await outlineIds(page)).length);
    await step('every starter beside pair is side by side at 1440 and 820 px', () => stepBeside(page));
    if (PREFIX === 'after') {
      await step('Home opens with a hero and its cup beside it', () => stepHero(page));
      await step('Composition: Daring slants pictures (bleeding only at the outer columns), Lively and Calm do not', () => stepComposition(page));
      await step('an image runs to the page edge and is slanted on its own', () => stepImageDecor(page));
      await step('Try another layout changes one section, deterministically, with undo', () => stepSectionAnother(page));
    }
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
    await context.close();
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed === 0 ? `\nbuilder-07-composition: all ${results.length} steps passed` : `\nbuilder-07-composition: ${failed} of ${results.length} steps failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
