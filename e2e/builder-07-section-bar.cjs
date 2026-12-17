/**
 * The section bar follows the scroll (R23): it names the section its controls act on. Checks, on the starter's
 * Home page:
 *   1. At 1440 px (fit), at 1440 px zoomed in and at 390 px, the canvas is scrolled to a stop in the middle of every
 *      section of the page itself and then swept from top to bottom; at each stop the bar names the section that
 *      crosses the reading line a third of the way down the canvas, worked out here from the drawn boxes (a section
 *      reaches halfway to its neighbours). Stops within the bar's hysteresis of a boundary are not judged; at the
 *      very top and bottom the bar names the first and last section. The site's shared top and footer are skipped.
 *   2. At 390 px (a tall page), a selected block wins while it is on screen, even with the reading line in another section; once it is
 *      scrolled away the bar follows the scroll, the block stays selected, and a swatch colours the section the
 *      bar names (one undo takes it back). A section selected in the outline wins in the same way.
 * At every judged stop the outline's "you are here" row (R25) must mark the same section as the bar: both read the
 * one current section (useSections `key`).
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-section-bar/.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { startEditor, stepper, expect, settled, useShots } = require('./editor-server.cjs');
const { readState, expected, scrollTo, scrollFor, expectHere, sweep, setWidth, lineInto } = require('./section-reading.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-section-bar');
useShots('builder-07-section-bar');
const shot = (page, name) => page.screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });
async function stepScroll(page) {
  const out = [await sweep(page, '1440 fit')];
  await scrollTo(page, 0);
  await shot(page, 'scroll-top-1440.png');
  const s = await readState(page);
  await scrollTo(page, scrollFor(s, (s.ext[s.order[2]].top + s.ext[s.order[2]].bottom) / 2));
  await shot(page, 'scroll-middle-1440.png');
  await page.getByTestId('zoom-in').click();
  await settled(page);
  out.push(await sweep(page, `1440 at ${await page.getByTestId('zoom').innerText()}`));
  await page.getByTestId('fit').click();
  await setWidth(page, 390);
  out.push(await sweep(page, '390'));
  await shot(page, 'scroll-bottom-390.png');
  await setWidth(page, 1440);
  return out.join('; ');
}

async function stepSelection(page) {
  await setWidth(page, 390);
  await scrollTo(page, 0);
  const start = await readState(page);
  const [, chosen, , ...rest] = start.order;
  const away = rest[rest.length - 1] ?? start.order[start.order.length - 1];
  const id = await page.locator(`[data-testid=outline-section][data-section="${chosen}"] [data-testid=outline-item]`).last().getAttribute('data-block-id');
  await page.locator(`[data-testid=outline-item][data-block-id="${id}"]`).click();
  await settled(page);
  // Keep the block on screen, just inside the top and then the bottom edge, so the reading line leaves its section.
  let s;
  let lineElsewhere = false;
  for (const edge of ['top', 'bottom']) {
    const box = await page.locator(`[data-testid=page] [data-block="${id}"]`).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
    s = await readState(page);
    await scrollTo(page, Math.max(0, s.scrollTop + (edge === 'top' ? box.bottom - (s.viewTop + 16) : box.top - (s.viewBottom - 16))));
    s = await readState(page);
    expectHere(s, chosen, `selected block on screen at the ${edge}`);
    if (expected(s) !== chosen && expected(s) !== undefined) lineElsewhere = true;
    if (lineElsewhere) break;
  }
  expect(lineElsewhere, 'never got the reading line out of the selected section with the block on screen');
  await shot(page, 'selection-on-screen.png');
  s = await lineInto(page, away);
  const gone = await page.locator(`[data-testid=page] [data-block="${id}"]`).first().evaluate((el, v) => { const r = el.getBoundingClientRect(); return r.bottom < v.top || r.top > v.bottom; }, { top: s.viewTop, bottom: s.viewBottom });
  expect(gone, 'the selected block is still on screen with the reading line in the last section');
  expectHere(s, away, 'selection scrolled away');
  expect(await page.locator(`[data-testid=outline-item][data-block-id="${id}"]`).evaluate((el) => el.classList.contains('on')), 'scrolling cleared the selection');
  await shot(page, 'selection-scrolled-away.png');
  const swatch = (await page.getByTestId('swatch-soft').getAttribute('aria-checked')) === 'true' ? 'swatch-accent' : 'swatch-soft';
  await page.getByTestId(swatch).click();
  await settled(page);
  await page.locator(`[data-testid=outline-section][data-section="${away}"] [data-testid=outline-section-row]`).click();
  await settled(page);
  expect((await page.getByTestId(swatch).getAttribute('aria-checked')) === 'true', `the swatch did not colour "${s.names[away]}", the section the bar named`);
  await page.locator(`[data-testid=outline-section][data-section="${chosen}"] [data-testid=outline-section-row]`).click();
  await settled(page);
  expect((await page.getByTestId(swatch).getAttribute('aria-checked')) !== 'true', `the swatch also coloured the selected "${s.names[chosen]}"`);
  // The selected section wins while on screen, and the bar follows the scroll once it is not.
  s = await readState(page);
  expectHere(s, chosen, 'selected section');
  s = await lineInto(page, away);
  const sectionOff = s.ext[chosen].bottom < s.viewTop || s.ext[chosen].top > s.viewBottom;
  expectHere(s, sectionOff ? away : chosen, `selected section ${sectionOff ? 'off' : 'on'} screen`);
  await page.keyboard.press('Escape');
  await page.getByTestId('undo').click();
  await settled(page);
  await setWidth(page, 1440);
  return `block ${id} in "${s.names[chosen]}" holds the bar on screen while the reading line is in another section; scrolled away the bar names "${s.names[away]}" and its swatch colours it; selected section ${sectionOff ? 'scrolled off' : 'stays on screen'}`;
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  try {
    await page.goto(`${server.url}/?all=1`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    await setWidth(page, 1440);
    await step('the bar names the section at the reading line while scrolling', () => stepScroll(page));
    await step('a selection on screen wins; scrolled away, the bar follows the scroll', () => stepSelection(page));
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
