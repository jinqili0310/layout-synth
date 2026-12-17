/**
 * Theme packs, end to end in a real browser (docs/editor/themes.md).
 *
 *   node e2e/builder-06-theme.cjs
 *
 * What it checks:
 *   1. The Style tab has one Look card per pack in docs/editor/themes.json; choosing one recolours the page.
 *   2. Under every pack, with sections in the soft, accent and inverse colours, the independent checker
 *      (e2e/theme-check, which reads themes.json itself and shares no code with the editor) passes on the canvas
 *      and on the Download export at 390, 820 and 1440 px: every colour is in the pack, every picture is in its
 *      section's colours with an edge, and every text meets its contrast rule.
 *   3. Colours never move a box: every block's rectangle is the same under every pack with the same fonts (G4).
 *   4. Changing one section's colour redraws only that section's pictures, with the same seeds; the pictures of other
 *      sections stay byte-identical.
 *   5. The Add tab's placeholder picture shuffles to another seed, and Add places exactly that picture; the image's
 *      own Shuffle changes its seed.
 *   6. The website sample, with every composite block, passes the check under every pack at 390 and 1440 px.
 *   7. Verify reports 0 violations under a dark pack; one fuzz page per pack (packs rotated in) passes both the
 *      colour check and Verify.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-06-theme/.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { mkdirSync, readFileSync } = require('node:fs');
const { startEditor, stepper, expect, settled, useShots, laidOut, tools, panelTab, selectBlock, verifyNow } = require('./editor-server.cjs');
const { loadThemes, checkPage } = require('./theme-check/check.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-06-theme');
useShots('builder-06-theme');
const WIDTHS = [390, 820, 1440];
const themes = loadThemes();
const PACKS = themes.packs.map((p) => p.id);

const shot = (page, name) => page.screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
}

async function usePack(page, id) {
  await panelTab(page, 'style');
  await page.getByTestId(`look-${id}`).click();
  await page.locator(`[data-testid=page][data-theme="${id}"]`).waitFor();
  await settled(page);
}

async function setTone(page, blockId, tone) {
  await selectBlock(page, blockId);
  await page.getByTestId(`swatch-${tone}`).click();
  await settled(page);
}

const summary = (r) => r.violations.slice(0, 4).map((v) => `${v.kind} ${v.selector} ${v.detail}`).join('; ');

async function openSample(page) {
  await tools(page);
  await page.getByTestId('sample-page').click();
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  await laidOut(page, 13);
}

async function stepLooks(page) {
  await panelTab(page, 'style');
  // The last card, Your colour (R38, builder-07-colour.cjs), derives a pack rather than naming one.
  const cards = await page.getByTestId('looks').locator('[role=radio]:not([data-testid=look-custom])').count();
  expect(cards === PACKS.length, `${cards} Look cards for ${PACKS.length} packs`);
  const colours = new Set();
  for (const id of PACKS) {
    await usePack(page, id);
    colours.add(await page.getByTestId('page').evaluate((el) => {
      const cs = getComputedStyle(el);
      return ['--lp-bg', '--lp-ink', '--lp-title', '--lp-accent', '--lp-soft'].map((v) => cs.getPropertyValue(v).trim()).join(' ');
    }));
    expect((await page.getByTestId(`look-${id}`).getAttribute('aria-checked')) === 'true', `${id} card not marked chosen`);
  }
  expect(colours.size === PACKS.length, `only ${colours.size} distinct colour sets for ${PACKS.length} packs`);
  await usePack(page, 'classic');
  await shot(page, 'looks.png');
  return `${cards} cards, ${colours.size} distinct colour sets`;
}

const rects = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els
  .map((el) => `${el.dataset.block}:${el.style.left},${el.style.top},${el.style.width},${el.style.height}`).sort().join('|'));

async function exported(page, context) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const html = readFileSync(await download.path(), 'utf8');
  const file = await context.newPage();
  return { file, html };
}

async function checkExport(context, page, id) {
  const { file, html } = await exported(page, context);
  const seen = [];
  for (const w of WIDTHS) {
    await file.setViewportSize({ width: w, height: 900 });
    await file.setContent(html, { waitUntil: 'load' });
    await file.locator(`#page[data-theme="${id}"] .lp-box`).first().waitFor();
    const r = await checkPage(file, themes);
    expect(r.ok, `${id} export at ${w} px: ${summary(r)}`);
    expect(r.counts.pictures === 4, `${id} export at ${w} px: ${r.counts.pictures} pictures`);
    if (w === 1440 && ['classic', 'nightshade', 'orchard'].includes(id)) await file.screenshot({ path: join(SHOTS, `export-${id}.png`), fullPage: true });
    seen.push(r.counts.elements);
  }
  await file.close();
  return seen;
}

async function stepPacks(page, context) {
  await setTone(page, 's1', 'inverse');
  await setTone(page, 's4', 'soft');
  await setTone(page, 's9', 'accent');
  await page.keyboard.press('Escape');
  const geometry = new Map();
  let checks = 0;
  for (const id of PACKS) {
    await usePack(page, id);
    for (const w of WIDTHS) {
      await setWidth(page, w);
      await page.mouse.move(2, 2);
      const r = await checkPage(page, themes);
      expect(r.ok, `${id} canvas at ${w} px: ${summary(r)}`);
      expect(r.counts.pictures === 4, `${id} canvas at ${w} px: ${r.counts.pictures} pictures`);
      // Colours never move a box; fonts may (G4), so packs are compared with the packs that share their fonts.
      const g = await rects(page);
      const { display, body } = themes.packs.find((p) => p.id === id).fonts;
      const key = `${w} ${display}/${body}`;
      if (!geometry.has(key)) geometry.set(key, g);
      expect(geometry.get(key) === g, `${id} moved boxes at ${w} px against a pack with the same fonts`);
      if (w === 1440) await shot(page, `canvas-${id}.png`);
      checks++;
    }
    await setWidth(page, 1315);
    await checkExport(context, page, id);
    checks += WIDTHS.length;
  }
  await usePack(page, 'classic');
  return `${checks} page checks (canvas and export, ${PACKS.length} packs x ${WIDTHS.length} widths), boxes identical under packs with the same fonts`;
}

const pictures = (page) => page.locator('[data-testid=page] svg.lp-pic').evaluateAll((els) => Object.fromEntries(els
  .map((el) => [el.closest('[data-block]').dataset.block, { html: el.outerHTML, seed: el.dataset.seed, tone: el.dataset.tone }])));

async function stepSectionPictures(page) {
  const before = await pictures(page);
  await setTone(page, 's9', 'soft');
  await page.keyboard.press('Escape');
  const after = await pictures(page);
  expect(before.s11.html !== after.s11.html, 's11 did not change with its section');
  expect(before.s11.seed === after.s11.seed, 's11 changed seed');
  expect(after.s11.tone === 'soft', `s11 tone ${after.s11.tone}`);
  for (const id of ['s2', 's5', 's7']) expect(before[id].html === after[id].html, `${id} changed though its section did not`);
  await setTone(page, 's9', 'accent');
  await page.keyboard.press('Escape');
  const back = await pictures(page);
  expect(back.s11.html === before.s11.html, 's11 is not the same picture after the colour came back');
  return 'only the section\'s own picture was redrawn, with the same seed; the other three stayed byte-identical';
}

async function stepShuffle(page) {
  await panelTab(page, 'add');
  const preview = page.getByTestId('picture-preview');
  const first = await preview.getAttribute('data-src');
  await page.getByTestId('picture-shuffle').click();
  const next = await preview.getAttribute('data-src');
  expect(first !== next, 'Shuffle kept the same picture');
  await shot(page, 'picture-card.png');
  await page.getByTestId('picture-add').click();
  await settled(page);
  const seed = next.split(':')[2];
  const added = page.locator(`[data-testid=page] svg.lp-pic[data-seed="${seed}"]`);
  expect((await added.count()) === 1, `the added picture (${next}) is not on the page`);
  await panelTab(page, 'block');
  await page.getByTestId('picture-shuffle-block').click();
  await settled(page);
  expect((await added.count()) === 0, 'the image\'s Shuffle kept its seed');
  return `${first} -> ${next}, added, then shuffled again`;
}

async function stepVerify(page) {
  await usePack(page, 'nightshade');
  const sample = await verifyNow(page);
  expect(/Verified/.test(sample) && /0 violations/.test(sample), `nightshade sample: ${sample}`);
  return `sample: ${sample}`;
}

/** One fuzz page (Tools > Random page, from @layout-synth/layout/fuzz) per pack, the packs rotated in. */
async function stepFuzz(page) {
  let pics = 0;
  for (const id of PACKS) {
    await tools(page);
    await page.getByTestId('random-page').click();
    if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
    await settled(page);
    await usePack(page, id);
    for (const w of [390, 1440]) {
      await setWidth(page, w);
      await page.mouse.move(2, 2);
      const r = await checkPage(page, themes);
      expect(r.ok, `fuzz page under ${id} at ${w} px: ${summary(r)}`);
      pics += r.counts.pictures;
    }
    const v = await verifyNow(page);
    expect(/Verified/.test(v) && /0 violations/.test(v), `fuzz page under ${id}: ${v}`);
  }
  await setWidth(page, 1315);
  return `${PACKS.length} fuzz pages, one per pack, ${pics} pictures checked, Verified: 0 violations on each`;
}

async function stepWebsite(page) {
  await tools(page);
  await page.getByTestId('website-page').click();
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  await settled(page);
  let texts = 0;
  for (const id of PACKS) {
    await usePack(page, id);
    for (const w of [390, 1440]) {
      await setWidth(page, w);
      await page.mouse.move(2, 2);
      const r = await checkPage(page, themes);
      expect(r.ok, `website under ${id} at ${w} px: ${summary(r)}`);
      texts += r.counts.texts;
    }
  }
  await usePack(page, 'classic');
  await setWidth(page, 1315);
  return `${PACKS.length} packs x 2 widths, ${texts} texts checked`;
}

async function main() {
  const { results, step } = stepper();
  mkdirSync(SHOTS, { recursive: true });
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());
    await page.goto(`${editor.url}?sample=engine&w=1315&all=1`, { waitUntil: 'load' });
    await openSample(page);
    await step('one Look card per pack, each recolours the page', () => stepLooks(page));
    await step('every pack passes the independent check on the canvas and the export', () => stepPacks(page, context));
    await step('a section colour redraws only that section\'s pictures', () => stepSectionPictures(page));
    await step('Shuffle tries another seed; Add places that picture', () => stepShuffle(page));
    await step('the website sample (banner, buttons, cards, footer) passes under every pack', () => stepWebsite(page));
    await step('Verify passes under a dark pack', () => stepVerify(page));
    await step('fuzz pages pass with the packs rotated in', () => stepFuzz(page));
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
