/**
 * Typefaces in each Look (G4, docs/editor/themes.md "Fonts", SPEC 2.7). Checks, on the Fernwood starter:
 *   1. Every Look card names its font pairing (display · body) from docs/editor/themes.json and
 *      docs/layout/data/font-metrics.json, and draws "Aa" in the display font.
 *   2. Under every pack the canvas draws headings in the display font and text in the body font (the bundled
 *      "<Family> Layout" faces, loaded), and Verify reports 0 violations at 390, 820 and 1440 px.
 *   3. Fonts reach the solver: a pack with other fonts moves boxes, two packs with the same fonts do not, and
 *      changing the Look is one undo step that restores the identical layout.
 *   4. Download embeds only the pack's own fonts as data URLs, and the exported file draws in them.
 * Per-font line widths against the model are checked by e2e/editor-text-parity.cjs (every Look).
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-fonts/.
 */
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { startEditor, stepper, expect, settled, shoot, useShots, verifyNow, panelTab } = require('./editor-server.cjs');

useShots('builder-07-fonts');
const DATA = join(__dirname, '..', 'docs');
const THEMES = JSON.parse(readFileSync(join(DATA, 'editor', 'themes.json'), 'utf8'));
const METRICS = JSON.parse(readFileSync(join(DATA, 'layout', 'data', 'font-metrics.json'), 'utf8'));
const FAMILY = new Map(METRICS.fonts.map((f) => [f.id, f.family]));
const PACKS = THEMES.packs.map((p) => p.id);
const fontsOf = (id) => THEMES.packs.find((p) => p.id === id).fonts;
const WIDTHS = [390, 820, 1440];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await page.waitForFunction((width) => document.querySelector('[data-testid=page]')?.getAttribute('data-width') === String(width), w);
  await settled(page);
}

async function closeTools(page) {
  const button = page.getByTestId('tools');
  if ((await button.getAttribute('aria-expanded')) === 'true') await button.click();
}

async function useLook(page, id) {
  await closeTools(page);
  await panelTab(page, 'style');
  await page.getByTestId(`look-${id}`).click();
  await page.locator(`[data-testid=page][data-theme="${id}"]`).waitFor();
  await settled(page);
}

const rects = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els
  .map((el) => `${el.dataset.block}:${el.style.left},${el.style.top},${el.style.width},${el.style.height}`).sort().join('|'));

/** The first family the browser draws headings and text in, and whether each bundled face has loaded. */
const drawnFonts = (page, root = '[data-testid=page]') => page.evaluate(async (sel) => {
  await document.fonts.ready;
  const first = (q) => {
    const el = document.querySelector(`${sel} ${q}`);
    return el ? getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim() : undefined;
  };
  const heading = first('.lp-box[data-kind="heading"] > .lp-text');
  // Body text: a text block, or the Home hero's body lines, the only body text in view at 390 px.
  const text = first(':is(.lp-box[data-kind="text"] > .lp-text, .lp-box[data-kind="hero"] .lc-hero-text)');
  const loaded = (f) => [...document.fonts].some((face) => face.family.replace(/["']/g, '') === f && face.status === 'loaded');
  return { heading, text, headingLoaded: loaded(heading), textLoaded: loaded(text) };
}, root);

async function stepCards(page) {
  await panelTab(page, 'style');
  for (const id of PACKS) {
    const { display, body } = fontsOf(id);
    const want = display === body ? FAMILY.get(display) : `${FAMILY.get(display)} · ${FAMILY.get(body)}`;
    const got = (await page.getByTestId(`look-fonts-${id}`).innerText()).trim();
    expect(got === want, `${id} card says "${got}", expected "${want}"`);
    const aa = await page.getByTestId(`look-${id}`).locator('.look-aa').evaluate((el) => getComputedStyle(el).fontFamily);
    expect(aa.includes(`${FAMILY.get(display)} Layout`), `${id} card draws Aa in ${aa}`);
  }
  await page.evaluate(() => document.fonts.ready);
  await shoot(page, 'look-cards.png', page.getByTestId('looks'));
  return `${PACKS.length} cards name their pairing`;
}

async function stepCanvas(page) {
  let checks = 0;
  for (const id of PACKS) {
    await useLook(page, id);
    const { display, body } = fontsOf(id);
    for (const w of WIDTHS) {
      await setWidth(page, w);
      const f = await drawnFonts(page);
      expect(f.heading === `${FAMILY.get(display)} Layout` && f.headingLoaded, `${id} at ${w}: headings drawn in ${f.heading} (loaded ${f.headingLoaded})`);
      expect(f.text === `${FAMILY.get(body)} Layout` && f.textLoaded, `${id} at ${w}: text drawn in ${f.text} (loaded ${f.textLoaded})`);
      const verified = await verifyNow(page);
      expect(/Verified: 0 violations/.test(verified), `${id} at ${w}: ${verified}`);
      checks++;
      if (w === 1440 && ['harbour', 'orchard', 'signal', 'letter'].includes(id)) {
        await closeTools(page);
        await shoot(page, `home-${id}-1440.png`);
      }
    }
  }
  await useLook(page, 'signal');
  await setWidth(page, 390);
  await shoot(page, 'home-signal-390.png');
  return `${checks} pack x width checks, 0 violations, headings and text in the pack's fonts`;
}

async function stepReflow(page) {
  const moved = [];
  let at;
  for (const w of [390, 560, 820, 1024, 1440]) {
    await setWidth(page, w);
    const geometry = {};
    for (const id of ['classic', 'signal']) {
      await useLook(page, id);
      geometry[id] = await rects(page);
    }
    if (geometry.classic !== geometry.signal) { moved.push(w); at ??= geometry; }
  }
  expect(moved.length > 0, 'Signal (Space Grotesk) did not move any box against Classic (Inter) at any width');
  await setWidth(page, moved[0]);
  await useLook(page, 'classic');
  const before = await rects(page);
  await useLook(page, 'signal');
  expect((await rects(page)) === at.signal, 'Signal layout differs from the first time');
  await page.keyboard.press(`${MOD}+z`);
  await page.locator('[data-testid=page][data-theme="classic"]').waitFor();
  await settled(page);
  expect((await rects(page)) === before, 'undo did not restore the identical layout');
  await page.keyboard.press(`${MOD}+Shift+z`);
  await page.locator('[data-testid=page][data-theme="signal"]').waitFor();
  await settled(page);
  expect((await rects(page)) === at.signal, 'redo did not give the Signal layout again');
  await shoot(page, `home-signal-${moved[0]}-reflowed.png`);
  await page.keyboard.press(`${MOD}+z`);
  await page.locator('[data-testid=page][data-theme="classic"]').waitFor();
  await settled(page);
  await shoot(page, `home-classic-${moved[0]}.png`);
  return `Classic and Signal boxes differ at ${moved.join(', ')} px; Classic → Signal is one undo step back to the identical layout`;
}

async function stepDownload(page, context) {
  const out = [];
  for (const id of ['letter', 'signal']) {
    await useLook(page, id);
    await setWidth(page, 1440);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
    const html = readFileSync(await download.path(), 'utf8');
    const { display, body } = fontsOf(id);
    const want = [...new Set([display, body])].map((f) => `${FAMILY.get(f)} Layout`).sort();
    const faces = [...html.matchAll(/@font-face\s*\{[^}]*font-family:\s*['"]?([^;'"]+)['"]?;[^}]*\}/g)].map((m) => m[1]).sort();
    expect(JSON.stringify(faces) === JSON.stringify(want), `${id} export has faces ${faces.join(', ')}; expected ${want.join(', ')}`);
    expect((html.match(/url\(['"]?data:font\/woff;base64,/g) ?? []).length === want.length, `${id} export does not inline ${want.length} woff data URLs`);
    const file = await context.newPage();
    await file.setViewportSize({ width: 1440, height: 900 });
    await file.setContent(html, { waitUntil: 'load' });
    await file.locator('#page .lp-box').first().waitFor();
    const f = await drawnFonts(file, '#page');
    expect(f.heading === `${FAMILY.get(display)} Layout` && f.headingLoaded, `${id} export draws headings in ${f.heading}`);
    expect(f.text === `${FAMILY.get(body)} Layout` && f.textLoaded, `${id} export draws text in ${f.text}`);
    if (id === 'letter') await shoot(file, 'export-letter-1440.png');
    await file.close();
    out.push(`${id}: ${faces.join(' + ')}`);
  }
  return out.join('; ');
}

async function main() {
  const { results, step } = stepper();
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await page.goto(`${editor.url}?w=1440`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    await step('every Look card names its font pairing', () => stepCards(page));
    await step('every pack draws in its fonts and verifies at 390, 820 and 1440 px', () => stepCanvas(page));
    await step('fonts reach the solver; a Look change is one undo step', () => stepReflow(page));
    await step('Download embeds only the pack\'s fonts and draws in them', () => stepDownload(page, context));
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
