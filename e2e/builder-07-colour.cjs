/**
 * "Your colour" (R38, docs/editor/themes.md "Your colour"). Checks, on the Fernwood starter (Look: Letter):
 *   1. The Style tab has a "Your colour" card. Choosing it starts from the current Look's accent, base and font
 *      pairing, and shows its controls: a native colour input, a hex field, Light/Dark and Fonts.
 *   2. A pick derives the whole pack. theme-check (e2e/theme-check, independent: it recovers the roles from the
 *      page's own CSS and checks every themes.json rule itself) passes on the canvas at 390, 820 and 1440 px with
 *      every section colour and its pictures, and Verify reports 0 violations. A pale pick is nudged and says so.
 *   3. The same pick gives the same roles; a pick, a typed hex, the base and the pairing are one undo step each.
 *   4. The pairing comes from the bundled fonts: the canvas draws in the chosen pairing's faces.
 *   5. The pick survives a reload; Download and Preview are drawn in the derived pack and pass theme-check.
 *   0. Undoing a pick leaves the saved page byte-identical to before it (a site without one is not rewritten).
 * Screenshots go to docs/layout/e2e-screenshots/builder-07-colour/.
 */
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { startEditor, stepper, expect, settled, shoot, useShots, verifyNow, panelTab } = require('./editor-server.cjs');
const { loadThemes, checkPage } = require('./theme-check/check.cjs');

useShots('builder-07-colour');
const themes = loadThemes();
const WIDTHS = [390, 820, 1440];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const summary = (r) => r.violations.slice(0, 5).map((v) => `${v.kind}: ${v.message}`).join('; ') || 'ok';
const themeOf = (page) => page.getByTestId('page').getAttribute('data-theme');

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

async function waitTheme(page, id) {
  await page.locator(`[data-testid=page][data-theme="${id}"]`).waitFor({ timeout: 10_000 });
  await settled(page);
}

async function pickColour(page, hex) {
  const id = await expectedAfter(page, { hex });
  await page.getByTestId('custom-colour').fill(hex);
  await waitTheme(page, id);
}

/** The id a change of the current pick gives, read from the current id. */
async function expectedAfter(page, change) {
  const m = /^custom-([0-9a-f]{6})-(light|dark)-([a-z]+)$/.exec(await themeOf(page));
  if (!m) throw new Error(`not a custom pack: ${await themeOf(page)}`);
  const next = { hex: m[1], base: m[2], fonts: m[3], ...change };
  return `custom-${next.hex.replace('#', '')}-${next.base}-${next.fonts}`;
}

/** theme-check on the canvas at every width, and Verify; returns the recovered roles. */
async function checkCanvas(page, label) {
  let roles;
  for (const w of WIDTHS) {
    await setWidth(page, w);
    await page.mouse.move(2, 2);
    const r = await checkPage(page, themes);
    expect(r.ok, `${label} canvas at ${w} px: ${summary(r)}`);
    expect(r.counts.texts > 0 && r.counts.pictures > 0, `${label} at ${w} px: checked ${r.counts.texts} texts, ${r.counts.pictures} pictures`);
    const id = await themeOf(page);
    expect(r.custom && r.custom[id], `${label}: theme-check did not recover the pack ${id}`);
    roles = r.custom[id];
    const verified = await verifyNow(page);
    expect(/Verified: 0 violations/.test(verified), `${label} at ${w}: ${verified}`);
    await closeTools(page);
  }
  return roles;
}

async function stepCard(page) {
  await panelTab(page, 'style');
  await shoot(page, 'style-tab-before.png', page.getByTestId('style-tab'));
  await setWidth(page, 1440);
  await shoot(page, 'home-letter-1440.png');
  const letter = themes.packs.find((p) => p.id === 'letter');
  await page.getByTestId('look-custom').click();
  const id = `custom-${letter.roles.accent.slice(1)}-light-letter`;
  await waitTheme(page, id);
  expect((await page.getByTestId('look-custom').getAttribute('aria-checked')) === 'true', 'the custom card is not checked');
  expect((await page.getByTestId('custom-hex').inputValue()) === letter.roles.accent, 'the hex field does not start from Letter\'s accent');
  expect((await page.getByTestId('custom-fonts').inputValue()) === 'letter', 'the pairing does not default to the previous Look\'s');
  for (const t of ['custom-colour', 'custom-base-light', 'custom-base-dark']) await page.getByTestId(t).waitFor();
  return `Your colour starts as ${id}`;
}

async function stepPicks(page, seen) {
  await pickColour(page, '#b58900');
  const note = (await page.getByTestId('custom-note').innerText()).trim();
  const m = /^Adjusted for readability: #b58900 → (#[0-9a-f]{6})$/.exec(note);
  expect(m, `no adjustment note for #b58900: "${note}"`);
  const roles = await checkCanvas(page, '#b58900');
  expect(roles.accent === m[1], `the page's accent ${roles.accent} is not the note's ${m[1]}`);
  seen.set(await themeOf(page), roles);
  await setWidth(page, 1440);
  await shoot(page, 'style-tab-after.png', page.getByTestId('style-tab'));
  await shoot(page, 'home-b58900-light-1440.png');
  await page.getByTestId('custom-hex').fill('#1d4ed8');
  await page.getByTestId('custom-hex').press('Enter');
  await waitTheme(page, 'custom-1d4ed8-light-letter');
  expect((await page.getByTestId('custom-note').count()) === 0, 'a passing pick shows an adjustment note');
  const blue = await checkCanvas(page, '#1d4ed8');
  expect(blue.accent === '#1d4ed8', `a passing pick is not kept exactly: ${blue.accent}`);
  seen.set(await themeOf(page), blue);
  await setWidth(page, 1440);
  await shoot(page, 'home-1d4ed8-light-1440.png');
  return `#b58900 → ${m[1]} (noted), #1d4ed8 kept; theme-check and Verify clean at ${WIDTHS.join(', ')} px`;
}

async function stepBaseAndFonts(page, seen) {
  await page.getByTestId('custom-hex').fill('#e11d48');
  await page.getByTestId('custom-hex').press('Enter');
  await waitTheme(page, 'custom-e11d48-light-letter');
  await page.getByTestId('custom-base-dark').click();
  await waitTheme(page, 'custom-e11d48-dark-letter');
  await page.getByTestId('custom-fonts').selectOption('signal');
  await waitTheme(page, 'custom-e11d48-dark-signal');
  const drawn = await page.evaluate(async () => {
    await document.fonts.ready;
    const el = document.querySelector('[data-testid=page] .lp-box[data-kind="heading"] > .lp-text, [data-testid=page] .lc-hero-title');
    return el ? getComputedStyle(el).fontFamily : '';
  });
  expect(/Space Grotesk Layout/.test(drawn), `headings drawn in ${drawn}, not Space Grotesk`);
  const bg = await page.getByTestId('page').evaluate((el) => getComputedStyle(el).getPropertyValue('--lp-bg').trim());
  const roles = await checkCanvas(page, '#e11d48 dark');
  expect(roles.background === bg, 'dark base background mismatch');
  seen.set(await themeOf(page), roles);
  await setWidth(page, 1440);
  await shoot(page, 'home-e11d48-dark-signal-1440.png');
  return `dark base and the Signal pairing (Space Grotesk) applied; background ${bg}`;
}

async function stepUndo(page, seen) {
  const ids = ['custom-e11d48-dark-letter', 'custom-e11d48-light-letter', 'custom-1d4ed8-light-letter'];
  // Shortcuts skip form fields (useShortcuts.ts), as in any editor; the Fonts select still has focus.
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  for (const id of ids) {
    await page.keyboard.press(`${MOD}+z`);
    await waitTheme(page, id);
  }
  await page.keyboard.press(`${MOD}+Shift+z`);
  await waitTheme(page, 'custom-e11d48-light-letter');
  await page.getByTestId('custom-hex').fill('#1d4ed8');
  await page.getByTestId('custom-hex').press('Enter');
  await waitTheme(page, 'custom-1d4ed8-light-letter');
  await page.mouse.move(2, 2);
  const again = (await checkPage(page, themes)).custom['custom-1d4ed8-light-letter'];
  expect(JSON.stringify(again) === JSON.stringify(seen.get('custom-1d4ed8-light-letter')), 'the same pick gave different roles');
  return 'each change was one undo step; the same pick gave the same 17 roles';
}

async function stepReload(page) {
  await page.reload({ waitUntil: 'load' });
  await waitTheme(page, 'custom-1d4ed8-light-letter');
  await panelTab(page, 'style');
  expect((await page.getByTestId('custom-hex').inputValue()) === '#1d4ed8', 'the hex field lost the pick after reload');
  return 'the pick survived a reload';
}

async function stepExport(page, context) {
  await setWidth(page, 1315);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const html = readFileSync(await download.path(), 'utf8');
  const file = await context.newPage();
  for (const w of [390, 1440]) {
    await file.setViewportSize({ width: w, height: 900 });
    await file.setContent(html, { waitUntil: 'load' });
    await file.locator('#page[data-theme="custom-1d4ed8-light-letter"] .lp-box').first().waitFor();
    const r = await checkPage(file, themes);
    expect(r.ok && r.counts.pictures > 0, `export at ${w}: ${summary(r)}`);
  }
  await file.close();
  await page.getByTestId('preview').click();
  const handle = await page.getByTestId('preview-frame').elementHandle({ timeout: 15_000 });
  const frame = await handle.contentFrame();
  await frame.locator('.lp-page[data-theme="custom-1d4ed8-light-letter"] .lp-box').first().waitFor({ timeout: 15_000 });
  const r = await checkPage(frame, themes);
  expect(r.ok, `preview: ${summary(r)}`);
  await page.getByTestId('exit-preview').click();
  await page.getByTestId('preview-overlay').waitFor({ state: 'detached' });
  return 'Download (390, 1440) and Preview pass theme-check in the derived pack';
}

const savedHome = (page) => page.evaluate(() => Object.keys(localStorage).sort().map((k) => `${k}=${localStorage.getItem(k)}`)
  .filter((e) => /"title":"Home"/.test(e)).join('\n'));

/** Classic then Letter first, so the page is in the editor's own saved form (a seeded page's key order is not). */
async function stepBytes(page) {
  await panelTab(page, 'style');
  await page.getByTestId('look-classic').click();
  await waitTheme(page, 'classic');
  await page.getByTestId('look-letter').click();
  await waitTheme(page, 'letter');
  await page.waitForTimeout(800);
  const before = await savedHome(page);
  await page.getByTestId('look-custom').click();
  await page.getByTestId('custom-look').waitFor();
  await pickColour(page, '#2a9d8f');
  await page.waitForTimeout(800);
  expect((await savedHome(page)) !== before, 'the pick was not saved');
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(`${MOD}+z`);
  await page.keyboard.press(`${MOD}+z`);
  await waitTheme(page, 'letter');
  await page.waitForTimeout(800);
  const after = await savedHome(page);
  expect(after === before, 'after undoing the pick the saved Home differs from before it');
  return `pick saved, then undone: the saved Home is byte-identical (${before.length} bytes)`;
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
    const seen = new Map();
    await step('a site without a custom colour stays byte-identical', () => stepBytes(page));
    await step('the Style tab has a "Your colour" card that starts from the current Look', () => stepCard(page));
    await step('a pick derives the whole pack; theme-check and Verify are clean; a pale pick is noted', () => stepPicks(page, seen));
    await step('the base and the bundled font pairing can be switched', () => stepBaseAndFonts(page, seen));
    await step('each change is one undo step and the same pick gives the same theme', () => stepUndo(page, seen));
    await step('the pick survives a reload', () => stepReload(page));
    await step('Download and Preview use the derived pack', () => stepExport(page, context));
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
