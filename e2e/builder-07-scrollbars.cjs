/**
 * The left sidebar's two scrolling regions (R30): the page list and "On this page". Checks, on the starter's 11 pages
 * with the Home outline, in a 1440 × 900 window and an 820 × 1180 one, with classic scroll bars (always shown) and
 * with overlay ones (shown while scrolling):
 *   1. Both scroll bars share one right edge and one inset from the sidebar's edge, and the same top inset under
 *      their region's heading.
 *   2. Neither region, nor the First steps card under them, changes size while the outline and the page list are
 *      scrolled, rows are hovered, a block is selected, the canvas scrolls to another section (the outline follows,
 *      R25), and another page is opened and the first reopened.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-scrollbars/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, useShots, shoot, outlineIds, selectBlock } = require('./editor-server.cjs');
const { readState, scrollTo } = require('./section-reading.cjs');

useShots('builder-07-scrollbars');

/** Each region's scrolling element (the region itself or the element in it that scrolls) and its scroll bar. */
const measure = (page) => page.evaluate(() => {
  const side = document.querySelector('[data-testid=sidebar]').getBoundingClientRect();
  const scroller = (region) => [region, ...region.querySelectorAll('*')].find((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY));
  const one = (sel) => {
    const region = document.querySelector(sel);
    const el = scroller(region);
    const r = el.getBoundingClientRect();
    const head = region.querySelector('.side-head').getBoundingClientRect();
    const cs = getComputedStyle(el);
    const right = r.right - parseFloat(cs.borderRightWidth);
    const bar = el.offsetWidth - el.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
    return {
      cls: el.className, right: Math.round(right * 10) / 10, inset: Math.round((side.right - right) * 10) / 10,
      topGap: Math.round((r.top - head.bottom) * 10) / 10, bar, overflows: el.scrollHeight > el.clientHeight + 1,
      region: Math.round(region.getBoundingClientRect().height * 10) / 10, height: Math.round(r.height * 10) / 10,
    };
  };
  const steps = document.querySelector('[data-testid=first-steps]');
  return {
    pages: one('.side-section.pages'), outline: one('.side-section.outline'),
    steps: steps ? Math.round(steps.getBoundingClientRect().height * 10) / 10 : 0,
    sideScroll: document.querySelector('[data-testid=sidebar]').scrollTop,
  };
});

const sizes = (m) => ({ pages: m.pages.region, pageScroller: m.pages.height, outline: m.outline.region, outlineScroller: m.outline.height, steps: m.steps, sideScroll: m.sideScroll });

/** The actions that must not move anything; each returns a label. */
const ACTIONS = [
  async (page) => { await page.locator('.side-section.outline').hover(); await page.mouse.wheel(0, 400); await page.waitForTimeout(150); return 'outline scrolled'; },
  async (page) => { await page.locator('.side-section.pages').hover(); await page.mouse.wheel(0, 200); await page.waitForTimeout(150); return 'page list scrolled'; },
  async (page) => { await page.getByTestId('page-item').nth(3).hover(); await page.getByTestId('outline-item').first().hover(); return 'rows hovered'; },
  async (page) => { await selectBlock(page, (await outlineIds(page))[2]); return 'block selected'; },
  async (page) => { const s = await readState(page); await scrollTo(page, s.max); await page.waitForTimeout(200); return 'canvas at the last section'; },
  async (page) => { await page.locator('[data-testid=page-item][data-page-id=shop]').click(); await settled(page); return 'Shop opened'; },
  async (page) => { await page.locator('[data-testid=page-item][data-page-id=home]').click(); await settled(page); return 'Home reopened'; },
];

async function check(page, label) {
  const first = await measure(page);
  expect(first.outline.overflows, `${label}: the outline must overflow to test anything ${JSON.stringify(first)}`);
  const problems = [];
  if (Math.abs(first.pages.right - first.outline.right) > 0.5) problems.push(`scroll bar right edges differ: page list ${first.pages.right}, outline ${first.outline.right}`);
  if (first.pages.bar !== first.outline.bar) problems.push(`scroll bar widths differ: ${first.pages.bar} vs ${first.outline.bar}`);
  if (Math.abs(first.pages.topGap - first.outline.topGap) > 0.5) problems.push(`top insets under the headings differ: ${first.pages.topGap} vs ${first.outline.topGap}`);
  const base = JSON.stringify(sizes(first));
  for (const act of ACTIONS) {
    const what = await act(page);
    const now = JSON.stringify(sizes(await measure(page)));
    if (now !== base) problems.push(`sizes changed after "${what}": ${now}`);
  }
  await page.keyboard.press('Escape');
  expect(problems.length === 0, `${label}, from ${base}: ${problems.join(' | ')}`);
  return `${label}: page list ${first.pages.overflows ? 'scrolls' : 'fits'}, edges ${first.pages.right}/${first.outline.right} (inset ${first.pages.inset}, bar ${first.pages.bar} px), sizes ${base} steady over ${ACTIONS.length} actions`;
}

async function run(browser, url, label, viewport, step) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  const name = `${label} ${viewport.width}`;
  await step(`${name}: one right edge, steady sizes`, async () => {
    const pages = await page.getByTestId('page-item').count();
    expect(pages >= 11, `expected the 11 starter pages, found ${pages}`);
    return check(page, name);
  });
  await page.locator('.side-section.outline').hover();
  await page.mouse.wheel(0, 300);
  await shoot(page, `${label}-${viewport.width}.png`, page.getByTestId('sidebar'));
  await step(`${name}: no page or console errors`, async () => {
    expect(errors.length === 0, errors.join('\n'));
    return 'none';
  });
  await context.close();
}

async function main() {
  const server = await startEditor();
  const { results, step } = stepper();
  // Classic: Playwright's --hide-scrollbars dropped, so the platform draws 15 px tracks (macOS "Show scroll bars:
  // Always"). Overlay: Playwright's default, where bars take no width, as overlay bars do at rest.
  const kinds = [['classic', { ignoreDefaultArgs: ['--hide-scrollbars'] }], ['overlay', {}]];
  try {
    for (const [label, options] of kinds) {
      const browser = await chromium.launch(options);
      for (const viewport of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }]) await run(browser, server.url, label, viewport, step);
      await browser.close();
    }
  } finally {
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
