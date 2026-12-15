/**
 * The divider between the page list and "On this page" (R31). On the starter's 11 pages with classic scroll bars,
 * in a 1440 × 900 window and an 820 × 1180 one:
 *   1. The divider is a focusable separator with its value, bounds and orientation, and a row-resize cursor.
 *   2. Dragging it down and up changes the page list's height by the drag; the arrow keys step it by one row.
 *   3. It clamps at both ends: the page list keeps its heading and two rows, "On this page" keeps its heading and
 *      two rows, and the page list never grows past its content (no space under the last page).
 *   4. After a drag both scroll bars still share one right edge, and scrolling, selecting and opening pages leave
 *      every size alone.
 *   5. A reload keeps the height, with no other height drawn first; a shorter window re-clamps it and a taller one
 *      gives it back; a double-click and Enter reset it to the default.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-sidebar-resize/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, useShots, shoot, outlineIds, selectBlock } = require('./editor-server.cjs');

useShots('builder-07-sidebar-resize');

const KEY = 'layout-editor:pages-height';
/** A window short enough to clamp the chosen height, with room for both regions' minimums beside the First steps card. */
const SHORT = 640;

const measure = (page) => page.evaluate(() => {
  const round = (n) => Math.round(n * 10) / 10;
  const box = (sel) => document.querySelector(sel).getBoundingClientRect();
  const list = document.querySelector('.side-section.pages .side-scroll');
  const outlineList = document.querySelector('.side-section.outline .side-scroll');
  const right = (el) => round(el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).borderRightWidth));
  const split = document.querySelector('[data-testid=pages-split]');
  const steps = document.querySelector('[data-testid=first-steps]');
  return {
    pages: round(box('.side-section.pages').height), outline: round(box('.side-section.outline').height),
    pagesHead: round(document.querySelector('.side-section.pages .side-head').getBoundingClientRect().height),
    outlineHead: round(document.querySelector('.side-section.outline .side-head').getBoundingClientRect().height),
    listContent: list.scrollHeight, listShown: list.clientHeight, row: round(list.querySelector('li').getBoundingClientRect().height),
    outlineShown: outlineList.clientHeight, pagesRight: right(list), outlineRight: right(outlineList),
    steps: steps ? round(steps.getBoundingClientRect().height) : 0,
    split: split && {
      role: split.getAttribute('role'), orientation: split.getAttribute('aria-orientation'), tab: split.tabIndex,
      now: Number(split.getAttribute('aria-valuenow')), min: Number(split.getAttribute('aria-valuemin')),
      max: Number(split.getAttribute('aria-valuemax')), cursor: getComputedStyle(split).cursor,
      y: split.getBoundingClientRect().top + split.getBoundingClientRect().height / 2,
      x: split.getBoundingClientRect().left + split.getBoundingClientRect().width / 2,
    },
  };
});

async function drag(page, dy) {
  const { split } = await measure(page);
  await page.mouse.move(split.x, split.y);
  await page.mouse.down();
  await page.mouse.move(split.x, split.y + dy / 2, { steps: 4 });
  await page.mouse.move(split.x, split.y + dy, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(50);
  return measure(page);
}

const near = (a, b) => Math.abs(a - b) <= 1;

/** Steps 2 to 4 at one window size; returns a summary. */
async function dragAndKeys(page, name) {
  const start = await measure(page);
  expect(start.split, `${name}: no divider between the page list and "On this page"`);
  const s = start.split;
  expect(s.role === 'separator' && s.orientation === 'horizontal' && s.tab === 0, `${name}: divider attributes ${JSON.stringify(s)}`);
  expect(s.cursor === 'row-resize', `${name}: divider cursor ${s.cursor}`);
  expect(near(s.now, start.pages), `${name}: aria-valuenow ${s.now} vs page list ${start.pages}`);
  const down = await drag(page, 60);
  expect(near(down.pages, start.pages + 60), `${name}: drag down 60 gave ${start.pages} → ${down.pages}`);
  const up = await drag(page, -90);
  expect(near(up.pages, down.pages - 90), `${name}: drag up 90 gave ${down.pages} → ${up.pages}`);
  await page.getByTestId('pages-split').focus();
  await page.keyboard.press('ArrowDown');
  const keyDown = await measure(page);
  expect(near(keyDown.pages, up.pages + keyDown.row), `${name}: ArrowDown gave ${up.pages} → ${keyDown.pages} (row ${keyDown.row})`);
  await page.keyboard.press('ArrowUp');
  const keyUp = await measure(page);
  expect(near(keyUp.pages, up.pages), `${name}: ArrowUp gave ${keyDown.pages} → ${keyUp.pages}`);
  const low = await drag(page, -2000);
  expect(near(low.pages, low.split.min) && near(low.split.now, low.pages), `${name}: top clamp ${low.pages} vs min ${low.split.min}`);
  expect(near(low.listShown, 2 * low.row), `${name}: at the top clamp the list shows ${low.listShown} px, not two rows of ${low.row}`);
  const high = await drag(page, 2000);
  expect(near(high.pages, high.split.max), `${name}: bottom clamp ${high.pages} vs max ${high.split.max}`);
  expect(high.outlineShown >= 2 * 28 - 1, `${name}: at the bottom clamp "On this page" shows only ${high.outlineShown} px`);
  expect(high.listContent <= high.listShown + 1 || high.outlineShown <= 2 * 28 + 1, `${name}: the list is clamped short of its content though "On this page" has room`);
  expect(high.listShown <= high.listContent, `${name}: space under the last page (${high.listShown} shown, ${high.listContent} content)`);
  await page.keyboard.press('Home');
  const home = await measure(page);
  await page.keyboard.press('End');
  const end = await measure(page);
  expect(near(home.pages, home.split.min) && near(end.pages, end.split.max), `${name}: Home ${home.pages}/${home.split.min}, End ${end.pages}/${end.split.max}`);
  const mid = await drag(page, -(end.pages - start.pages) + 45);
  expect(near(mid.pagesRight, mid.outlineRight), `${name}: after a drag the scroll bar edges differ: ${mid.pagesRight} vs ${mid.outlineRight}`);
  return { start, mid, low, high };
}

/** Scrolling, selecting and opening pages after a drag must not move anything. */
async function steady(page, name) {
  const sizes = (m) => JSON.stringify({ pages: m.pages, outline: m.outline, steps: m.steps });
  const base = sizes(await measure(page));
  await page.locator('.side-section.outline').hover();
  await page.mouse.wheel(0, 300);
  await selectBlock(page, (await outlineIds(page))[2]);
  await page.locator('[data-testid=page-item][data-page-id=shop]').click();
  await settled(page);
  await page.locator('[data-testid=page-item][data-page-id=home]').click();
  await settled(page);
  await page.keyboard.press('Escape');
  const now = sizes(await measure(page));
  expect(now === base, `${name}: sizes changed after scroll, select and page switches: ${base} → ${now}`);
  return base;
}

/** Heights of the page list in every animation frame from the start of a load, to catch a jump. */
async function reloadFrames(page) {
  await page.evaluate(() => sessionStorage.setItem('record-split', '1'));
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  return page.evaluate(() => {
    sessionStorage.removeItem('record-split');
    return window.__splitFrames || [];
  });
}

async function run(browser, url, viewport, step) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('record-split')) return;
    window.__splitFrames = [];
    const tick = () => {
      const el = document.querySelector('.side-section.pages');
      if (el && el.querySelector('li')) window.__splitFrames.push(Math.round(el.getBoundingClientRect().height));
      if (window.__splitFrames.length < 40) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  const name = `${viewport.width}`;
  const fresh = await measure(page);
  await shoot(page, `default-${viewport.width}.png`, page.getByTestId('sidebar'));
  let mid;
  await step(`${name}: drag, keys and clamps`, async () => {
    const r = await dragAndKeys(page, name);
    mid = r.mid;
    return `default ${r.start.pages}, range ${r.low.pages}–${r.high.pages} (content ${r.high.listContent + r.high.pagesHead}), edges ${r.mid.pagesRight}/${r.mid.outlineRight}`;
  });
  if (!mid) {
    await context.close();
    return;
  }
  await page.mouse.move(mid.split.x, mid.split.y);
  await shoot(page, `dragged-${viewport.width}.png`, page.getByTestId('sidebar'));
  await step(`${name}: sizes steady after a drag`, async () => steady(page, name));
  await step(`${name}: reload keeps the height without a jump`, async () => {
    const stored = await page.evaluate((k) => localStorage.getItem(k), KEY);
    expect(stored !== null, 'the height was not saved');
    const frames = await reloadFrames(page);
    const after = await measure(page);
    expect(near(after.pages, mid.pages), `after reload ${after.pages}, before ${mid.pages}`);
    expect(frames.length > 0 && frames.every((h) => near(h, after.pages)), `heights drawn while loading: ${frames.join(',')}`);
    return `${stored} px kept; ${frames.length} frames all ${after.pages}`;
  });
  await step(`${name}: a shorter window re-clamps, a taller one gives it back`, async () => {
    await page.setViewportSize({ width: viewport.width, height: SHORT });
    await page.waitForTimeout(100);
    const small = await measure(page);
    await page.setViewportSize(viewport);
    await page.waitForTimeout(100);
    const back = await measure(page);
    expect(small.pages < mid.pages && near(small.pages, small.split.max) && small.outlineShown >= 2 * 28 - 1, `short window: page list ${small.pages}, max ${small.split.max}, outline shows ${small.outlineShown}`);
    expect(near(back.pages, mid.pages), `taller again: ${back.pages}, chosen ${mid.pages}`);
    return `${SHORT} px tall: ${small.pages} (max ${small.split.max}, outline shows ${small.outlineShown}); back to ${back.pages}`;
  });
  await step(`${name}: double-click and Enter reset to the default`, async () => {
    const { split } = await measure(page);
    await page.mouse.dblclick(split.x, split.y);
    const reset = await measure(page);
    expect(near(reset.pages, fresh.pages), `double-click gave ${reset.pages}, default ${fresh.pages}`);
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY) === null, 'reset kept a saved height');
    await drag(page, 40);
    await page.getByTestId('pages-split').focus();
    await page.keyboard.press('Enter');
    const entered = await measure(page);
    expect(near(entered.pages, fresh.pages), `Enter gave ${entered.pages}, default ${fresh.pages}`);
    return `default ${fresh.pages}`;
  });
  await step(`${name}: no page or console errors`, async () => {
    expect(errors.length === 0, errors.join('\n'));
    return 'none';
  });
  await context.close();
}

async function main() {
  const server = await startEditor();
  const { results, step } = stepper();
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }]) await run(browser, server.url, viewport, step);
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
