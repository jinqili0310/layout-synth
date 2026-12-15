/**
 * One current section (R25): the section bar and the "On this page" outline's "you are here" row (a ringed dot and
 * a bar at the row's left edge) both read useSections `key`. Checks, on the starter's Home page:
 *   1. At 1440 px and at 390 px the canvas is swept from top to bottom; at every judged stop the bar and the outline
 *      mark the same section, the one at the reading line (section-reading.cjs; the selection cases are in
 *      builder-07-section-bar.cjs, which asserts the outline too).
 *   2. Red case: with the outline's marker or the bar's name left on the previous section (only one of them
 *      updated), the check fails.
 *   3. Clicking a section row in the outline scrolls the canvas to it, and the bar and the marker follow; scrolling
 *      on, both follow the scroll once the selected section is off screen.
 *   4. In a short window, where the sidebar overflows, the marked row is scrolled into the sidebar's view.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-current/.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { startEditor, stepper, expect, settled, useShots } = require('./editor-server.cjs');
const { readState, scrollTo, markIs, barIs, expectHere, sweep, setWidth, lineInto } = require('./section-reading.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-current');
useShots('builder-07-current');
const shot = (page, name) => page.screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });

async function stepSweep(page) {
  const out = [await sweep(page, '1440')];
  await lineInto(page, (await readState(page)).order[2]);
  await shot(page, 'scrolled-1440.png');
  await setWidth(page, 390);
  out.push(await sweep(page, '390'));
  await setWidth(page, 1440);
  return out.join('; ');
}

const throws = (fn) => {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
};

/** Leaves one of the two on the previous section, as if it alone had not updated, and checks the check catches it. */
async function stepRed(page) {
  await setWidth(page, 1440);
  await scrollTo(page, 0);
  let s = await lineInto(page, (await readState(page)).order[2]);
  const [prev, , now] = s.order;
  expectHere(s, now, 'before tampering');
  await page.evaluate(([from, to]) => {
    const row = (k) => document.querySelector(`[data-testid=outline-section][data-section="${k}"] [data-testid=outline-section-row]`);
    row(from)?.removeAttribute('data-current');
    row(to)?.setAttribute('data-current', 'true');
  }, [now, prev]);
  s = await readState(page);
  const outlineStale = !markIs(s, now) && barIs(s, now) && throws(() => expectHere(s, now, 'outline stale'));
  await page.evaluate((name) => { const el = document.querySelector('[data-testid=section-bar-name]'); if (el) el.textContent = `Section · ${name}`; }, s.names[prev]);
  await page.evaluate(([from, to]) => {
    const row = (k) => document.querySelector(`[data-testid=outline-section][data-section="${k}"] [data-testid=outline-section-row]`);
    row(to)?.removeAttribute('data-current');
    row(from)?.setAttribute('data-current', 'true');
  }, [now, prev]);
  s = await readState(page);
  const barStale = markIs(s, now) && !barIs(s, now) && throws(() => expectHere(s, now, 'bar stale'));
  expect(outlineStale, 'a stale outline marker was not caught');
  expect(barStale, 'a stale bar name was not caught');
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  await setWidth(page, 1440);
  return `outline left on "${s.names[prev]}" while the bar names "${s.names[now]}": caught; bar left on "${s.names[prev]}" while the outline marks "${s.names[now]}": caught`;
}

const rowOf = (page, key) => page.locator(`[data-testid=outline-section][data-section="${key}"] [data-testid=outline-section-row]`);

async function stepClick(page) {
  await setWidth(page, 390);
  await scrollTo(page, 0);
  const { order, names } = await readState(page);
  const last = order[order.length - 1];
  await rowOf(page, last).click();
  await settled(page);
  let s = await readState(page);
  expect(s.scrollTop > 0, 'clicking the last section row did not scroll the canvas');
  expect(s.ext[last].top < s.viewBottom && s.ext[last].bottom > s.viewTop, `"${names[last]}" is not on screen after clicking its row`);
  expectHere(s, last, `clicked "${names[last]}"`);
  expect((await rowOf(page, last).getAttribute('aria-pressed')) === 'true', 'the clicked row is not selected');
  await shot(page, 'clicked-last-390.png');
  await rowOf(page, order[0]).click();
  await settled(page);
  s = await readState(page);
  expectHere(s, order[0], `clicked "${names[order[0]]}"`);
  s = await lineInto(page, order[order.length - 2]);
  const off = s.ext[order[0]].bottom < s.viewTop;
  expectHere(s, off ? order[order.length - 2] : order[0], `selected "${names[order[0]]}" ${off ? 'scrolled away' : 'on screen'}`);
  expect((await rowOf(page, order[0]).getAttribute('aria-pressed')) === 'true', 'scrolling cleared the section selection');
  await page.keyboard.press('Escape');
  await setWidth(page, 1440);
  return `clicking "${names[last]}" scrolled to ${s.scrollTop ? 'it' : '?'} and both name it; selected "${names[order[0]]}" ${off ? 'scrolled away, both follow the scroll' : 'stays on screen and wins'}`;
}

/** The marked row's place inside its nearest scrolling ancestor. */
const markedInView = (page) => page.evaluate(() => {
  const row = document.querySelector('[data-testid=outline-section-row][data-current]');
  if (!row) return { found: false };
  let box = row.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (!box) return { found: true, overflows: false, inside: true };
  const r = row.getBoundingClientRect();
  const v = box.getBoundingClientRect();
  return { found: true, overflows: true, inside: r.top >= v.top - 1 && r.bottom <= v.bottom + 1, row: [r.top, r.bottom], view: [v.top, v.bottom], cls: box.className };
});

async function stepOverflow(page) {
  await page.setViewportSize({ width: 1440, height: 760 });
  await settled(page);
  await setWidth(page, 1440);
  const notes = [];
  let overflowed = false;
  for (const where of ['bottom', 'top']) {
    const { max } = await readState(page);
    await scrollTo(page, where === 'bottom' ? max : 0);
    const s = await readState(page);
    expectHere(s, where === 'bottom' ? s.order[s.order.length - 1] : s.order[0], `short window, ${where}`);
    const v = await markedInView(page);
    expect(v.found && v.inside, `short window, ${where}: the marked row is out of the sidebar's view ${JSON.stringify(v)}`);
    overflowed ||= v.overflows;
    notes.push(`${where}: "${s.names[s.marked[0]]}" in view`);
    if (where === 'bottom') await shot(page, 'short-window-bottom.png');
  }
  expect(overflowed, 'the sidebar never overflowed, so the check proved nothing');
  await page.setViewportSize({ width: 1440, height: 900 });
  await settled(page);
  return notes.join('; ');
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
    await step('the bar and the outline mark the same section at every stop', () => stepSweep(page));
    await step('red case: only one of them updating is caught', () => stepRed(page));
    await step('clicking a section row scrolls there; both follow', () => stepClick(page));
    await step('the marked row stays in view in an overflowing sidebar', () => stepOverflow(page));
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
