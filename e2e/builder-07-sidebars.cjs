/**
 * Side-panel spacing and resizable sidebars (R54, R55; docs/editor/sidebars.md), on the starter in a 1440 × 900 window:
 *   1. Each sidebar has a drag handle on its inner edge: a focusable vertical separator with its width as value and
 *      its range, and a col-resize cursor. Both start at their defaults, 240 and 288.
 *   2. At the narrowest, default and widest widths, nothing in either sidebar runs past its edge or scrolls sideways:
 *      the left sidebar, and the right panel's Site panel (the menu bar's Block tab, with the menu-bar and footer
 *      choosers each inside the panel), Add tab, Style tab and a block's Block tab. The canvas takes the rest of the window, and the Site panel's fields and previews reflow to the width.
 *   3. Dragging a handle changes its panel by the drag; the arrow, Page, Home and End keys step it and stop at its
 *      range; a reload keeps both widths; a double-click and Enter reset a panel to its default.
 *   4. The widths are an editor preference: resizing leaves every other stored byte and the undo history alone, and
 *      undo after a resize undoes the last edit, not the width.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-sidebars/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, useShots, shoot, panelTab, selectBlock } = require('./editor-server.cjs');

useShots('builder-07-sidebars');

const KEY = 'layout-editor:sidebar-widths';
const RANGE = { left: { min: 200, initial: 240, max: 400 }, right: { min: 272, initial: 288, max: 480 } };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

const handle = (page, side) => page.getByTestId(`resize-${side}`);

const widths = (page) => page.evaluate(() => {
  const w = (sel) => Math.round(document.querySelector(sel)?.getBoundingClientRect().width ?? -1);
  const value = (side) => {
    const el = document.querySelector(`[data-testid=resize-${side}]`);
    return el && { now: Number(el.getAttribute('aria-valuenow')), min: Number(el.getAttribute('aria-valuemin')), max: Number(el.getAttribute('aria-valuemax')) };
  };
  return { left: w('.sidebar'), right: w('.rightpanel'), work: w('.workspace'), window: window.innerWidth, handles: { left: value('left'), right: value('right') } };
});

/** What runs past a panel's edges or makes it, or a scroller in it, scroll sideways. */
const overflowIn = (page, sel) => page.evaluate((selector) => {
  const panel = document.querySelector(selector);
  const edge = panel.getBoundingClientRect();
  const bad = [];
  for (const s of [panel, ...panel.querySelectorAll('.tab-scroll, .side-scroll, .tabs, .tab-body')]) {
    if (s.scrollWidth > s.clientWidth + 1) bad.push(`${s.className} scrolls sideways (${s.scrollWidth} > ${s.clientWidth})`);
  }
  for (const el of panel.querySelectorAll('*')) {
    if (el.closest('.visually-hidden')) continue;
    const b = el.getBoundingClientRect();
    if (b.width === 0 || b.height === 0) continue;
    if (b.right > edge.right + 0.5 || b.left < edge.left - 0.5) bad.push(`${el.tagName.toLowerCase()}.${el.className} at ${Math.round(b.left)}–${Math.round(b.right)} (panel ${Math.round(edge.left)}–${Math.round(edge.right)})`);
  }
  return bad;
}, sel);

/** The menu-bar and footer choosers in the Site panel: each card inside its chooser, each chooser inside the panel. */
const choosersFit = (page) => page.evaluate(() => {
  const panel = document.querySelector('.rightpanel').getBoundingClientRect();
  return ['navbar-styles', 'footer-styles'].map((id) => {
    const box = document.querySelector(`[data-testid=${id}]`);
    if (!box) return `${id}: missing`;
    const b = box.getBoundingClientRect();
    const cards = [...box.children].map((c) => c.getBoundingClientRect());
    const wide = cards.filter((c) => c.right > b.right + 0.5 || c.left < b.left - 0.5).length;
    return wide || b.right > panel.right + 0.5 || box.scrollWidth > box.clientWidth + 1
      ? `${id}: ${wide} of ${cards.length} cards past a ${Math.round(b.width)} px chooser` : '';
  }).filter(Boolean);
});

async function sitePanel(page) {
  await selectBlock(page, 'site-top');
  await panelTab(page, 'block');
  await settled(page);
}

/** Overflow in the left sidebar and in each right-panel view. */
async function everyView(page) {
  const found = [];
  const look = async (name, sel) => { for (const b of await overflowIn(page, sel)) found.push(`${name}: ${b}`); };
  await look('left sidebar', '.sidebar');
  await sitePanel(page);
  await look('Site panel', '.rightpanel');
  found.push(...await choosersFit(page));
  await selectBlock(page, 'home-hero');
  await panelTab(page, 'block');
  await settled(page);
  await look('hero Block tab', '.rightpanel');
  await panelTab(page, 'add');
  await look('Add tab', '.rightpanel');
  await panelTab(page, 'style');
  await look('Style tab', '.rightpanel');
  return found;
}

async function key(page, side, name, times = 1) {
  await handle(page, side).focus();
  for (let i = 0; i < times; i++) await page.keyboard.press(name);
  await page.waitForTimeout(50);
  return widths(page);
}

async function drag(page, side, dx) {
  const box = await handle(page, side).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y, { steps: 4 });
  await page.mouse.move(x + dx, y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(50);
  return widths(page);
}

/** Every stored byte but the widths, and whether undo and redo are on. */
const storedState = (page) => page.evaluate((skip) => JSON.stringify({
  stored: Object.keys(localStorage).filter((k) => k !== skip).sort().map((k) => [k, localStorage.getItem(k)]),
  undo: document.querySelector('[data-testid=undo]')?.disabled, redo: document.querySelector('[data-testid=redo]')?.disabled,
}), KEY);

const thumbWidth = (page) => page.locator('[data-testid=navbar-style] .footer-thumb').first().evaluate((el) => Math.round(el.getBoundingClientRect().width));
const nameWidth = (page) => page.getByTestId('site-name-input').evaluate((el) => Math.round(el.getBoundingClientRect().width));
const fills = (w) => Math.abs(w.left + w.work + w.right - w.window) <= 1;

async function main() {
  const { url, stop } = await startEditor();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);

    await step('each sidebar has a focusable separator on its inner edge, at its default width', async () => {
      for (const side of ['left', 'right']) {
        const el = handle(page, side);
        expect((await el.count()) === 1, `no ${side} handle`);
        const a = await el.evaluate((n) => ({ role: n.getAttribute('role'), o: n.getAttribute('aria-orientation'), tab: n.tabIndex, cursor: getComputedStyle(n).cursor }));
        expect(a.role === 'separator' && a.o === 'vertical' && a.tab === 0 && a.cursor === 'col-resize', `${side}: ${JSON.stringify(a)}`);
      }
      const w = await widths(page);
      expect(w.left === RANGE.left.initial && w.right === RANGE.right.initial, `widths ${w.left}, ${w.right}`);
      expect(w.handles.left.now === w.left && w.handles.right.now === w.right, `aria-valuenow ${JSON.stringify(w.handles)}`);
      const edges = await page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const mid = (b) => b.left + b.width / 2;
        return { left: mid(r('[data-testid=resize-left]')) - r('.sidebar').right, right: mid(r('[data-testid=resize-right]')) - r('.rightpanel').left };
      });
      expect(Math.abs(edges.left) <= 1 && Math.abs(edges.right) <= 1, `handles off the edges: ${JSON.stringify(edges)}`);
      return `${w.left} and ${w.right} px`;
    });

    await step('at the default widths nothing overflows either sidebar', async () => {
      const found = await everyView(page);
      expect(found.length === 0, found.slice(0, 6).join('\n'));
      await sitePanel(page);
      await shoot(page, 'site-panel-after.png', page.getByTestId('right-panel'));
      return 'left sidebar, Site panel, hero Block tab, Add tab, Style tab';
    });

    const thumbAt = {};
    for (const [label, press] of [['narrowest', 'Home'], ['widest', 'End']]) {
      await step(`at the ${label} widths nothing overflows, the canvas takes the rest and the panel reflows`, async () => {
        await sitePanel(page);
        const before = { thumb: await thumbWidth(page), name: await nameWidth(page) };
        await key(page, 'left', press);
        const w = await key(page, 'right', press);
        const want = press === 'Home' ? 'min' : 'max';
        expect(w.left === RANGE.left[want] && w.right === RANGE.right[want], `widths ${w.left}, ${w.right}`);
        expect(fills(w), `left ${w.left} + canvas ${w.work} + right ${w.right} ≠ ${w.window}`);
        const after = { thumb: await thumbWidth(page), name: await nameWidth(page) };
        const grew = press === 'End';
        expect(grew ? after.thumb > before.thumb && after.name > before.name : after.thumb < before.thumb && after.name < before.name, `no reflow: ${JSON.stringify({ before, after })}`);
        thumbAt[label] = after.thumb;
        const found = await everyView(page);
        expect(found.length === 0, found.slice(0, 6).join('\n'));
        await sitePanel(page);
        await shoot(page, `sidebars-${label === 'narrowest' ? 'min' : 'max'}-1440.png`);
        return `${w.left} | canvas ${w.work} | ${w.right}; menu-bar preview ${after.thumb} px wide`;
      });
    }

    await step('Enter and a double-click put each panel back to its default', async () => {
      await key(page, 'left', 'Enter');
      await handle(page, 'right').dblclick();
      await page.waitForTimeout(50);
      const w = await widths(page);
      expect(w.left === RANGE.left.initial && w.right === RANGE.right.initial, `widths ${w.left}, ${w.right}`);
      const stored = await page.evaluate((k) => localStorage.getItem(k), KEY);
      expect(stored === null, `still stored: ${stored}`);
    });

    await step('dragging a handle changes its panel by the drag, within its range', async () => {
      let w = await drag(page, 'left', 80);
      expect(w.left === RANGE.left.initial + 80, `left after +80: ${w.left}`);
      w = await drag(page, 'right', -100);
      expect(w.right === RANGE.right.initial + 100, `right after −100: ${w.right}`);
      w = await drag(page, 'left', -400);
      expect(w.left === RANGE.left.min, `left past its minimum: ${w.left}`);
      w = await drag(page, 'right', -600);
      expect(w.right === RANGE.right.max, `right past its maximum: ${w.right}`);
      expect(fills(w), 'the canvas does not take the rest');
      return `left ${w.left}, right ${w.right}`;
    });

    await step('arrow and Page keys step a panel; the edge moves the way the arrow points', async () => {
      await key(page, 'left', 'Enter');
      await key(page, 'right', 'Enter');
      let w = await key(page, 'left', 'ArrowRight', 3);
      expect(w.left === RANGE.left.initial + 48, `left after 3 × →: ${w.left}`);
      w = await key(page, 'right', 'ArrowLeft', 2);
      expect(w.right === RANGE.right.initial + 32, `right after 2 × ←: ${w.right}`);
      w = await key(page, 'right', 'PageUp');
      expect(w.right === RANGE.right.initial + 32 + 64, `right after Page Up: ${w.right}`);
      w = await key(page, 'right', 'PageDown');
      expect(w.right === RANGE.right.initial + 32, `right after Page Down: ${w.right}`);
      w = await key(page, 'right', 'ArrowRight', 10);
      expect(w.right === RANGE.right.min && w.handles.right.now === RANGE.right.min, `right does not stop at its minimum: ${w.right}`);
      w = await key(page, 'right', 'ArrowLeft', 3);
      return `left ${w.left}, right ${w.right}`;
    });

    await step('a reload keeps both widths', async () => {
      const before = await widths(page);
      await page.reload({ waitUntil: 'load' });
      await settled(page);
      const after = await widths(page);
      expect(after.left === before.left && after.right === before.right, `${before.left}/${before.right} became ${after.left}/${after.right}`);
      expect(after.handles.left.now === after.left && after.handles.right.now === after.right, 'aria-valuenow is not the width');
      return `${after.left} and ${after.right} px`;
    });

    await step('resizing leaves the stored site, its pages and the undo history alone', async () => {
      await sitePanel(page);
      const input = page.getByTestId('site-name-input');
      const name = await input.inputValue();
      await input.fill(`${name} Co`);
      await settled(page);
      const before = await storedState(page);
      await drag(page, 'right', -40);
      await key(page, 'left', 'ArrowLeft', 2);
      await key(page, 'right', 'End');
      await settled(page);
      expect((await storedState(page)) === before, 'resizing changed stored bytes or the undo state');
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      const w = await widths(page);
      await page.keyboard.press(`${MOD}+z`);
      await settled(page);
      expect((await input.inputValue()) === name, 'undo did not undo the rename');
      const after = await widths(page);
      expect(after.left === w.left && after.right === w.right, 'undo changed a width');
      await key(page, 'left', 'Enter');
      await key(page, 'right', 'Enter');
      return 'undo took back the rename; the widths stayed';
    });

    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
  } finally {
    await browser.close();
    await stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length ? `\n${failed.length} of ${results.length} failed` : `\nall ${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
