/**
 * The section bar sits at the top right of the section it acts on (R57; docs/editor/sections.md), not in one fixed
 * place above the canvas. On the starter's home page:
 *   1. at page widths 390, 820 and 1440, at a stop in every section and in a top-to-bottom sweep, the bar is by the
 *      section it names and the outline's "you are here" row names the same section (R25). Where the section has room
 *      at its top right (data-where="inside"), the bar's box is inside the section's box, 12 px in from its right edge
 *      (or the canvas's, if that is nearer) and 12 px below its top, or below the top of the canvas while the
 *      section's top is scrolled away, but never past the section's bottom. Where it has not (R61), the bar is just
 *      outside the section (above, below, beside the page or the nearest free strip) and covers no block;
 *   2. the same holds at the phone, tablet and desktop device sizes, and in a window 820 px wide (page width 390);
 *   3. with a block selected at the section's top right, the bar keeps clear of its selection chrome and the
 *      toolbar;
 *   4. the bar is not shown in Preview, and is hidden while a block is being dragged.
 * A section's box is taken from what is drawn, not from the bar's own anchor: the page's left and right edges, and
 * from halfway between its blocks and the previous section's to halfway between its blocks and the next one's (the
 * page's top and bottom for the first and last). No page error and no console error is allowed. Screenshots go to
 * docs/layout/e2e-screenshots/builder-09-section-anchor/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, useShots, shoot } = require('./editor-server.cjs');
const { scrollTo, setWidth } = require('./section-reading.cjs');

useShots('builder-09-section-anchor');

const INSET = 12;
const SLACK = 3;

/** The canvas's visible box, every section's box (shared ones too), the bar's box, and the section it names. */
const geometry = (page) => page.evaluate(() => {
  const R = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
  const canvas = document.querySelector('[data-testid=canvas]');
  const c = R(canvas);
  const view = { left: c.left, top: c.top, right: c.left + canvas.clientWidth, bottom: c.top + canvas.clientHeight };
  const pageBox = R(document.querySelector('[data-testid=page]'));
  const groups = [...document.querySelectorAll('[data-testid=outline-section]')];
  const extents = [];
  for (const g of groups) {
    const ids = new Set([...g.querySelectorAll('[data-testid=outline-item]')].map((i) => i.dataset.blockId));
    let top = Infinity;
    let bottom = -Infinity;
    for (const el of document.querySelectorAll('[data-testid=page] .lp-box')) {
      if (!ids.has(el.dataset.block)) continue;
      const r = el.getBoundingClientRect();
      top = Math.min(top, r.top);
      bottom = Math.max(bottom, r.bottom);
    }
    if (top < Infinity) extents.push({ key: g.dataset.section, name: g.querySelector('.outline-section .ellipsis')?.textContent ?? '', top, bottom });
  }
  extents.sort((a, b) => a.top - b.top);
  const sections = extents.map((e, i) => ({
    key: e.key, name: e.name, left: pageBox.left, right: pageBox.right,
    top: i === 0 ? pageBox.top : (extents[i - 1].bottom + e.top) / 2,
    bottom: i === extents.length - 1 ? pageBox.bottom : (e.bottom + extents[i + 1].top) / 2,
  }));
  const barEl = document.querySelector('[data-testid=section-bar]');
  const bar = barEl && barEl.getBoundingClientRect().width > 0 && getComputedStyle(barEl).visibility !== 'hidden' ? R(barEl) : null;
  const marked = [...document.querySelectorAll('[data-testid=outline-section-row][data-current]')].map((el) => el.closest('[data-testid=outline-section]')?.dataset.section);
  const where = document.querySelector('[data-testid=section-anchor]')?.dataset.where ?? '';
  const blocks = [...document.querySelectorAll('[data-testid=page] .lp-box')].map(R).filter((b) => b.right > b.left);
  return { view, sections, bar, where, blocks, name: document.querySelector('[data-testid=section-bar-name]')?.textContent ?? '', marked, scrollTop: canvas.scrollTop, max: canvas.scrollHeight - canvas.clientHeight };
});

const fmt = (r) => r ? `[${[r.left, r.top, r.right, r.bottom].map(Math.round).join(',')}]` : 'none';

const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Fails unless the bar is anchored at the top right of the section it names (see the header). Returns that section. */
function expectAnchored(g, where) {
  expect(g.bar, `${where}: no section bar`);
  const s = g.sections.find((x) => g.name === `Section · ${x.name}` || g.name === `${x.name} · every page`);
  expect(s, `${where}: the bar names "${g.name}", no drawn section has that name`);
  const b = g.bar;
  const covered = g.blocks.find((x) => overlaps(b, x));
  expect(!covered, `${where}: bar ${fmt(b)} (${g.where}) covers a block ${fmt(covered)}`);
  if (g.where === 'inside') {
    const inside = b.left >= s.left - SLACK && b.right <= s.right + SLACK && b.top >= s.top - SLACK && b.bottom <= s.bottom + SLACK;
    expect(inside, `${where}: bar ${fmt(b)} is not inside section "${s.name}" ${fmt(s)}`);
    const right = Math.min(s.right, g.view.right) - INSET;
    expect(Math.abs(b.right - right) <= SLACK, `${where}: bar right ${Math.round(b.right)}, expected ${Math.round(right)} (section "${s.name}" ${fmt(s)})`);
    const top = Math.min(Math.max(s.top, g.view.top) + INSET, s.bottom - INSET - (b.bottom - b.top));
    expect(Math.abs(b.top - top) <= SLACK, `${where}: bar top ${Math.round(b.top)}, expected ${Math.round(top)} (section "${s.name}" ${fmt(s)}, view top ${Math.round(g.view.top)})`);
  } else {
    const h = b.bottom - b.top;
    const near = b.bottom >= s.top - 2 * h && b.top <= s.bottom + 2 * h;
    expect(near, `${where}: bar ${fmt(b)} (${g.where}) is not by section "${s.name}" ${fmt(s)}`);
  }
  expect(g.marked.length === 1 && g.marked[0] === s.key, `${where}: outline marks [${g.marked.join(', ')}], the bar is on "${s.key}"`);
  return s;
}

/** Whether section `s` is tall enough on screen to hold the bar with its insets (short ones are judged as overflow). */
const roomy = (g, s) => s.bottom - s.top >= (g.bar ? g.bar.bottom - g.bar.top : 36) + 2 * INSET;

/** A stop in the middle of every section's visible stretch, then a sweep from top to bottom in sixths of the view. */
async function sweepAnchored(page, label) {
  await scrollTo(page, 0);
  const first = await geometry(page);
  const stops = new Set([0, first.max]);
  for (const s of first.sections) stops.add(Math.max(0, Math.min(first.max, Math.round(s.top - first.view.top))));
  const step = Math.max(40, Math.round((first.view.bottom - first.view.top) / 6));
  for (let t = 0; t < first.max; t += step) stops.add(t);
  const named = new Set();
  let judged = 0;
  for (const t of [...stops].sort((a, b) => a - b)) {
    await scrollTo(page, t);
    const g = await geometry(page);
    const s = g.sections.find((x) => g.name === `Section · ${x.name}` || g.name === `${x.name} · every page`);
    if (s && !roomy(g, s)) continue;
    named.add(expectAnchored(g, `${label} at scroll ${t}`).key);
    judged++;
  }
  expect(named.size >= 2, `${label}: the bar was only ever on ${[...named].join(', ')}`);
  return `${label}: ${judged} stops, on ${named.size} sections`;
}

/** The selected block's box with its chrome (tab above, + buttons and handles at the sides and bottom). */
const chromeBox = (page, id) => page.evaluate((blockId) => {
  const r = document.querySelector(`[data-testid=page] .lp-box[data-block="${blockId}"]`).getBoundingClientRect();
  const parts = [...document.querySelectorAll('.selection, .selection *, [class*=handle], [class*=plus]')].map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0);
  const box = { left: r.left - 20, top: r.top - 30, right: r.right + 20, bottom: r.bottom + 20 };
  const toolbar = document.querySelector('.toolbar').getBoundingClientRect();
  return { box, parts: parts.length, toolbar: { left: toolbar.left, top: toolbar.top, right: toolbar.right, bottom: toolbar.bottom } };
}, id);


async function main() {
  const { url, stop } = await startEditor();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  const before = process.env.SHOT_BEFORE === '1';
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);

    for (const w of [1440, 820, 390]) {
      await step(`at page width ${w} the bar is at the top right of its section at every scroll stop`, async () => {
        await setWidth(page, w);
        await scrollTo(page, 0);
        if (before && w === 1440) await shoot(page, 'before-1440-top.png');
        if (!before) await shoot(page, `anchored-${w}-top.png`);
        const got = await sweepAnchored(page, `${w} px`);
        await scrollTo(page, Math.round((await geometry(page)).max / 2));
        if (before && w === 1440) await shoot(page, 'before-1440-middle.png');
        if (!before) await shoot(page, `anchored-${w}-middle.png`);
        return got;
      });
    }

    await step('a tall section scrolled past its top keeps the bar at the top of what shows, inside the section', async () => {
      await setWidth(page, 390);
      const g0 = await geometry(page);
      const tall = g0.sections.filter((s) => s.bottom - s.top > (g0.view.bottom - g0.view.top) / 2).sort((a, b) => (b.bottom - b.top) - (a.bottom - a.top))[0];
      expect(tall, 'no section taller than half the view');
      await scrollTo(page, Math.round(g0.scrollTop + tall.top - g0.view.top + 200));
      const g = await geometry(page);
      const s = expectAnchored(g, `"${tall.name}" scrolled 200 px past its top`);
      expect(s.top < g.view.top && Math.abs(g.bar.top - (g.view.top + INSET)) <= SLACK, `bar top ${Math.round(g.bar.top)} (${g.where}), view top ${Math.round(g.view.top)}`);
      expect(g.bar.bottom <= s.bottom, `bar ${fmt(g.bar)} runs past the bottom of "${s.name}" ${fmt(s)}`);
      if (!before) await shoot(page, 'sticky-390.png');
      return `"${s.name}" top ${Math.round(s.top - g.view.top)} px above the view; bar ${Math.round(g.bar.top - g.view.top)} px below it`;
    });

    for (const device of ['phone', 'tablet', 'desktop']) {
      await step(`at the ${device} device size the bar is at the top right of its section`, async () => {
        await page.getByTestId(`device-${device}`).click();
        await settled(page);
        return sweepAnchored(page, device);
      });
    }

    await step('in a window 820 px wide the bar is at the top right of its section', async () => {
      await page.setViewportSize({ width: 820, height: 900 });
      await settled(page);
      await setWidth(page, 390);
      const got = await sweepAnchored(page, '820 window');
      if (!before) await shoot(page, 'window-820.png');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await settled(page);
      return got;
    });

    await step('with a block at the section top right selected, the bar keeps clear of its chrome and the toolbar', async () => {
      await scrollTo(page, 0);
      const id = await page.locator('[data-testid=outline-item]').filter({ hasText: 'A fresh cup' }).first().getAttribute('data-block-id');
      await page.locator(`[data-testid=outline-item][data-block-id="${id}"]`).click();
      await settled(page);
      const g = await geometry(page);
      expect(g.bar, 'no section bar');
      expectAnchored(g, 'with "A fresh cup" selected');
      const c = await chromeBox(page, id);
      expect(!overlaps(g.bar, c.box), `bar ${fmt(g.bar)} covers the selection chrome ${fmt(c.box)}`);
      expect(!overlaps(g.bar, c.toolbar), `bar ${fmt(g.bar)} covers the toolbar ${fmt(c.toolbar)}`);
      if (before) await shoot(page, 'before-selected.png');
      else await shoot(page, 'selected-dodges.png');
      return `bar ${fmt(g.bar)}, chrome ${fmt(c.box)}`;
    });

    await step('the bar is hidden while a block is dragged', async () => {
      const id = await page.locator('[data-testid=outline-item]').filter({ hasText: 'A fresh cup' }).first().getAttribute('data-block-id');
      const box = await page.locator(`[data-testid=page] .lp-box[data-block="${id}"]`).boundingBox();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 60, y + 40, { steps: 6 });
      await page.mouse.move(x - 120, y + 80, { steps: 6 });
      const g = await geometry(page);
      await page.mouse.move(x, y, { steps: 6 });
      await page.mouse.up();
      await page.keyboard.press('Escape');
      await settled(page);
      expect(g.bar === null, `the bar shows at ${fmt(g.bar)} during the drag`);
    });

    await step('the bar is not shown in Preview', async () => {
      await page.getByTestId('preview').click();
      await page.getByTestId('preview-frame').waitFor({ timeout: 15_000 });
      const g = await geometry(page).catch(() => ({ bar: null }));
      const visible = await page.locator('[data-testid=section-bar]').evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().width > 0).length);
      await page.keyboard.press('Escape');
      expect(visible === 0 && g.bar === null, `${visible} section bar(s) shown in Preview`);
    });

    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.slice(0, 3).join(' | '));
    });
  } finally {
    await browser.close();
    await stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
