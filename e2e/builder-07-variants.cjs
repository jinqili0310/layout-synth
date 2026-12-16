/**
 * "Try another layout" shows the section's layouts and lets the user pick (R39), in named styles (R42), each
 * previewed live on the canvas (R44). docs/editor/composition.md. Checks, at 1440 and 820 px on Home:
 *   1. The picker is a labelled dialog with a listbox of at least 2 distinct real previews, the current one marked
 *      and focused, every other with 0 verifier violations.
 *   2. Focusing an option (arrow keys) and hovering one draws its solved boxes on the canvas before any pick;
 *      Escape draws the page again, with no undo step and nothing stored, and gives focus back to the button.
 *   3. Picking commits exactly the previewed layout as one undo step, verifies with 0 violations, and undo
 *      restores the page.
 *   4. At least 5 distinct styles on the starter pages each verify with 0 violations at 1440, 820 and 390 px.
 *   5. Measurements (printed): picker open to all options solved, switch time and main-thread ms per frame of the
 *      preview animation, on Home and on a 1,000-block random page.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-variants/.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { startEditor, stepper, expect, settled, useShots, shoot, laidOut, outlineIds, verifyNow, tools, selectBlock } = require('./editor-server.cjs');
const { setWidth, openPage, openPicker, options, canvasBoxes, canvasShows, previewed, stored, undoDisabled, scrollToBlock, measureSwitch, verified: allVerified } = require('./variants-picker.cjs');

useShots('builder-07-variants');
const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-variants');
const SECTION = 'home-week';
const STYLE_SECTIONS = [['Home', 'home-week'], ['Home', 'home-visit'], ['Home', 'home-why'], ['About', 'about-how'], ['Shop', 'shop-beans']];
const verified = (text) => /^Verified: 0 violations/.test(text);
const measured = [];

async function closeTools(page) {
  if ((await page.getByTestId('tools').getAttribute('aria-expanded')) === 'true') await page.getByTestId('tools').click();
}

async function stepPicker(page, w) {
  await openPage(page, 'Home');
  await setWidth(page, w);
  const list = await openPicker(page, SECTION);
  expect(list.length >= 2, `only ${list.length} options`);
  expect(list.filter((o) => o.current).length === 1 && list[0].current, 'the current layout is not marked first');
  expect(list.filter((o) => !o.current).every((o) => o.violations === 0), `violations: ${list.map((o) => `${o.label} ${o.violations}`).join(', ')}`);
  expect(new Set(list.map((o) => JSON.stringify(Object.entries(o.boxes).sort()))).size === list.length, 'two options lay out alike');
  expect(await page.getByRole('dialog', { name: /Layouts for/ }).isVisible(), 'the picker is not a labelled dialog');
  expect(await page.getByRole('listbox').getAttribute('aria-label') !== null, 'the listbox has no label');
  const focused = await page.evaluate(() => document.activeElement?.dataset.key);
  expect(focused === 'current', `focus is on ${focused}`);
  await scrollToBlock(page, SECTION);
  await shoot(page, `picker-open-${w}.png`);
  return `${list.length} options: ${list.map((o) => o.label).join(', ')}`;
}

async function stepPreview(page, w) {
  const list = await options(page);
  const ids = Object.keys(list[0].boxes);
  const before = await canvasBoxes(page, ids);
  const saved = await stored(page);
  const undoBefore = await undoDisabled(page);
  await page.keyboard.press('ArrowDown');
  await previewed(page, list[1]);
  await page.waitForTimeout(250);
  await shoot(page, `preview-focus-${w}.png`);
  const hovered = list[list.length - 1];
  await page.locator(`[data-testid=variant-option][data-key="${hovered.key}"]`).hover();
  await previewed(page, hovered);
  expect(await stored(page) === saved, 'a preview was stored');
  expect(await undoDisabled(page) === undoBefore, 'a preview made an undo step');
  await page.keyboard.press('Escape');
  await page.getByTestId('layout-picker').waitFor({ state: 'detached' });
  await previewed(page, list[0]);
  expect(JSON.stringify(await canvasBoxes(page, ids)) === JSON.stringify(before), 'Escape did not draw the page again');
  expect(await stored(page) === saved, 'Escape stored a change');
  expect(await undoDisabled(page) === undoBefore, 'Escape made an undo step');
  const back = await page.evaluate(() => document.activeElement?.dataset.testid);
  expect(back === 'try-another', `focus went to ${back}`);
  return `focus previews ${list[1].label}, hover previews ${hovered.label}; Escape restores, nothing stored`;
}

async function stepPick(page, w) {
  const list = await openPicker(page, SECTION);
  const ids = Object.keys(list[0].boxes);
  const before = await canvasBoxes(page, ids);
  await shoot(page, `before-pick-${w}.png`);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const chosen = list[2] ?? list[1];
  await previewed(page, chosen);
  await page.keyboard.press('Enter');
  await page.getByTestId('layout-picker').waitFor({ state: 'detached' });
  await settled(page);
  const shows = await canvasShows(page, chosen);
  expect(shows.ok, `the committed layout is not the previewed one: off ${shows.off.join(', ')}`);
  expect(!(await undoDisabled(page)), 'the pick made no undo step');
  await scrollToBlock(page, SECTION);
  await shoot(page, `after-pick-${w}.png`);
  const result = await verifyNow(page);
  expect(verified(result), result);
  await closeTools(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  await settled(page);
  expect(JSON.stringify(await canvasBoxes(page, ids)) === JSON.stringify(before), 'one undo did not restore the page');
  return `picked ${chosen.label}: same boxes as its preview; ${result.split('\n')[0]}; one undo restores`;
}

async function stepStyles(page) {
  const done = new Map();
  for (const [name, section] of STYLE_SECTIONS) {
    await openPage(page, name);
    await setWidth(page, 1440);
    const list = await openPicker(page, section);
    await page.keyboard.press('Escape');
    for (const option of list.filter((o) => o.key.startsWith('style:') && !done.has(o.key))) {
      const checks = await checkStyle(page, section, option);
      done.set(option.key, `${option.label} (${name}) ${checks}`);
    }
  }
  expect(done.size >= 5, `only ${done.size} styles`);
  return `${done.size} styles, 0 violations at 1440/820/390: ${[...done.values()].join('; ')}`;
}

async function checkStyle(page, section, option) {
  await openPicker(page, section);
  await page.locator(`[data-testid=variant-option][data-key="${option.key}"]`).click();
  await page.getByTestId('layout-picker').waitFor({ state: 'detached' });
  await settled(page);
  const slug = option.key.slice('style:'.length);
  for (const w of [1440, 820, 390]) {
    if (w !== 1440) await setWidth(page, w);
    const result = await verifyNow(page);
    expect(verified(result), `${option.label} at ${w}: ${result}`);
    await closeTools(page);
    if (w !== 820) {
      await scrollToBlock(page, section);
      await shoot(page, `style-${slug}-${w}.png`);
    }
  }
  await setWidth(page, 1440);
  await page.getByRole('button', { name: 'Undo' }).click();
  await settled(page);
  return '✓';
}

/** Screenshots of the canvas while an option slides into place, animations left running. */
async function stepSequence(page) {
  await openPage(page, 'Home');
  await setWidth(page, 1440);
  await openPicker(page, SECTION);
  await scrollToBlock(page, SECTION);
  await page.keyboard.press('ArrowDown');
  for (const [i, t] of [0, 60, 120, 400].entries()) {
    await page.waitForTimeout(i === 0 ? 30 : t - [0, 60, 120, 400][i - 1]);
    await page.screenshot({ path: join(SHOTS, `live-preview-${i + 1}.png`) });
  }
  await page.keyboard.press('Escape');
  return 'live-preview-1..4.png';
}

async function measure(page, cdp, label, block) {
  const opened = Date.now();
  const list = await openPicker(page, block, 300_000, true);
  const switches = [];
  for (let i = 1; i < Math.min(list.length, 4); i++) switches.push(await measureSwitch(page, cdp, 'ArrowDown'));
  await allVerified(page, 300_000);
  const wall = Date.now() - opened;
  const picker = page.getByTestId('layout-picker');
  const [readyMs, allMs, layerMs] = await Promise.all(['data-ready-ms', 'data-all-ms', 'data-switch-ms'].map(async (a) => Number(await picker.getAttribute(a))));
  const final = await options(page);
  const bad = final.filter((o) => !o.current && o.violations !== 0);
  expect(bad.length === 0, `options without a clean verdict: ${bad.map((o) => `${o.label}=${o.violations}`).join(', ')}`);
  await page.keyboard.press('Escape');
  const max = (k) => Math.max(...switches.map((s) => s[k] ?? 0));
  const row = { label, options: final.length, readyMs, allMs, wall, switchDomMs: max('domMs'), switchPaintMs: max('paintMs'), layerMs, maxFrameMs: max('maxFrameMs'), slowFrames: switches.reduce((n, s) => n + s.slowFrames, 0), longTaskMs: max('longTaskMs'), mainMsPerFrame: max('mainMsPerFrame') };
  measured.push(row);
  return JSON.stringify(row);
}

async function randomPage(page) {
  const menu = await tools(page);
  await menu.getByLabel('Random page size').selectOption('1000');
  await page.getByTestId('random-page').click();
  await laidOut(page, 1000, 300_000);
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  return outlineIds(page);
}

/** A fresh 1,000-block page each time, so the option solver has not seen it: once clicked at once, once warmed. */
async function stepBig(page, cdp) {
  let ids = await randomPage(page);
  const cold = await measure(page, cdp, '1,000-block page, clicked at once (cold)', ids[ids.length - 1]);
  ids = await randomPage(page);
  // A selected block warms the option solver (useLayoutPicker.ts), as while a reader finds the button.
  await selectBlock(page, ids[ids.length - 1]);
  await page.waitForTimeout(8000);
  const warm = await measure(page, cdp, '1,000-block page, a block selected first (warm)', ids[ids.length - 1]);
  return `${cold}; ${warm}`;
}

async function main() {
  const { results, step } = stepper();
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());
    await page.goto(`${editor.url}/?w=1440`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await laidOut(page, (await outlineIds(page)).length);
    for (const w of [1440, 820]) {
      await step(`${w} px: the picker lists distinct real previews, the current one marked and focused, 0 violations`, () => stepPicker(page, w));
      await step(`${w} px: focus and hover preview the option's solved boxes on the canvas; Escape restores`, () => stepPreview(page, w));
      await step(`${w} px: a pick commits the previewed layout as one undo step with 0 violations`, () => stepPick(page, w));
    }
    await step('at least 5 styles on the starter pages verify at 1440, 820 and 390 px', () => stepStyles(page));
    await step('the live preview slides boxes into place (screenshot sequence)', () => stepSequence(page));
    await step('measured: Home, picker open to all solved, switch and frame cost', async () => {
      await openPage(page, 'Home');
      await setWidth(page, 1440);
      return measure(page, cdp, 'Home (starter)', SECTION);
    });
    if (!process.env.SKIP_BIG) await step('measured: a 1,000-block page, picker open to all solved, switch and frame cost', () => stepBig(page, cdp));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
    await context.close();
  } finally {
    await browser.close();
    await editor.stop();
  }
  console.log(`\nmeasurements: ${JSON.stringify(measured, null, 1)}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed === 0 ? `\nbuilder-07-variants: all ${results.length} steps passed` : `\nbuilder-07-variants: ${failed} of ${results.length} steps failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
