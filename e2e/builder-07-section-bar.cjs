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
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-section-bar/.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { startEditor, stepper, expect, settled, useShots } = require('./editor-server.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-section-bar');
useShots('builder-07-section-bar');
const shot = (page, name) => page.screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });
/** The bar's hysteresis (readingSection.ts) plus rounding: stops this close to a boundary are not judged. */
const NEAR = 28;

/** The canvas, the page's own sections (outline order) and each one's drawn extent on screen, and the bar. */
const readState = (page) => page.evaluate(() => {
  const canvas = document.querySelector('[data-testid=canvas]');
  const order = [];
  const names = {};
  const owner = {};
  for (const group of document.querySelectorAll('[data-testid=outline-section]')) {
    if (group.dataset.shared === 'true') continue;
    const key = group.dataset.section;
    order.push(key);
    names[key] = group.querySelector('.outline-section .ellipsis')?.textContent ?? '';
    for (const item of group.querySelectorAll('[data-testid=outline-item]')) owner[item.dataset.blockId] = key;
  }
  const ext = {};
  for (const el of document.querySelectorAll('[data-testid=page] .lp-box')) {
    const key = owner[el.dataset.block];
    if (!key) continue;
    const r = el.getBoundingClientRect();
    const e = ext[key] ?? (ext[key] = { top: Infinity, bottom: -Infinity });
    e.top = Math.min(e.top, r.top);
    e.bottom = Math.max(e.bottom, r.bottom);
  }
  const top = canvas.getBoundingClientRect().top;
  return {
    line: top + canvas.clientHeight / 3, viewTop: top, viewBottom: top + canvas.clientHeight,
    scrollTop: canvas.scrollTop, max: canvas.scrollHeight - canvas.clientHeight,
    order: order.filter((k) => ext[k]), names, ext,
    bar: document.querySelector('[data-testid=section-bar-name]')?.textContent ?? '',
  };
});

/** The section the bar should name, or undefined when the line is too near a boundary to judge. */
function expected(s) {
  const { order, ext, line } = s;
  if (s.scrollTop <= 2) return order[0];
  if (s.scrollTop >= s.max - 2) return order[order.length - 1];
  for (let i = 0; i < order.length - 1; i++) {
    const boundary = (ext[order[i]].bottom + ext[order[i + 1]].top) / 2;
    if (Math.abs(line - boundary) <= NEAR) return undefined;
    if (line < boundary) return order[i];
  }
  return order[order.length - 1];
}

async function scrollTo(page, top) {
  await page.getByTestId('canvas').evaluate((el, t) => { el.scrollTop = t; }, top);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
}

const barIs = (s, key) => s.bar === `Section · ${s.names[key]}`;

async function judge(page, where) {
  const s = await readState(page);
  const want = expected(s);
  if (want === undefined) return 'skip';
  expect(barIs(s, want), `${where}: bar "${s.bar}", the reading line is in "${s.names[want]}"`);
  return want;
}

/** Stops at the middle of every section, then a sweep from top to bottom in steps of a sixth of the view. */
async function sweep(page, label) {
  await scrollTo(page, 0);
  const first = await readState(page);
  const seen = new Set();
  for (const key of first.order) {
    const s = await readState(page);
    const middle = (s.ext[key].top + s.ext[key].bottom) / 2;
    await scrollTo(page, Math.max(0, Math.min(s.max, s.scrollTop + middle - s.line)));
    const got = await judge(page, `${label} stop at "${s.names[key]}"`);
    if (got !== 'skip') seen.add(got);
  }
  let judged = 0;
  let skipped = 0;
  const { max } = await readState(page);
  const step = Math.max(40, Math.round((first.viewBottom - first.viewTop) / 6));
  for (let top = 0; ; top = Math.min(max, top + step)) {
    await scrollTo(page, top);
    const got = await judge(page, `${label} sweep at ${top}`);
    if (got === 'skip') skipped++;
    else {
      judged++;
      seen.add(got);
    }
    if (top >= max) break;
  }
  expect(seen.size === first.order.length, `${label}: the bar named ${seen.size} of ${first.order.length} sections`);
  return `${label}: ${first.order.length} sections, ${judged} sweep stops judged, ${skipped} near a boundary`;
}

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
}

async function stepScroll(page) {
  const out = [await sweep(page, '1440 fit')];
  await scrollTo(page, 0);
  await shot(page, 'scroll-top-1440.png');
  const s = await readState(page);
  await scrollTo(page, s.scrollTop + (s.ext[s.order[2]].top + s.ext[s.order[2]].bottom) / 2 - s.line);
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

/** Scrolls so the reading line is in the middle of section `key`. */
async function lineInto(page, key) {
  const s = await readState(page);
  await scrollTo(page, Math.max(0, Math.min(s.max, s.scrollTop + (s.ext[key].top + s.ext[key].bottom) / 2 - s.line)));
  return readState(page);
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
    expect(barIs(s, chosen), `selected block on screen at the ${edge}: bar "${s.bar}", selected in "${s.names[chosen]}"`);
    if (expected(s) !== chosen && expected(s) !== undefined) lineElsewhere = true;
    if (lineElsewhere) break;
  }
  expect(lineElsewhere, 'never got the reading line out of the selected section with the block on screen');
  await shot(page, 'selection-on-screen.png');
  s = await lineInto(page, away);
  const gone = await page.locator(`[data-testid=page] [data-block="${id}"]`).first().evaluate((el, v) => { const r = el.getBoundingClientRect(); return r.bottom < v.top || r.top > v.bottom; }, { top: s.viewTop, bottom: s.viewBottom });
  expect(gone, 'the selected block is still on screen with the reading line in the last section');
  expect(barIs(s, away), `selection scrolled away: bar "${s.bar}", reading line in "${s.names[away]}"`);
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
  expect(barIs(s, chosen), `selected section: bar "${s.bar}"`);
  s = await lineInto(page, away);
  const sectionOff = s.ext[chosen].bottom < s.viewTop || s.ext[chosen].top > s.viewBottom;
  expect(barIs(s, sectionOff ? away : chosen), `selected section ${sectionOff ? 'off' : 'on'} screen: bar "${s.bar}"`);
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
