/**
 * Editor chrome never covers block content or other chrome (R61; docs/editor/sections.md "Where the bar sits"). On the
 * starter's home page, with the menu bar at the top selected (its Menu links editor open), a block in a middle section
 * selected, and the footer selected:
 *   1. in a window 1180 px wide (the user's report) and at page widths 390, 820, 1180 and 1440 in a 1440 px window, and
 *      zoomed out to 18% or less, the section bar is fully inside the canvas and intersects no drawn block, no part
 *      of the selection chrome (outline, label tab, its + buttons and resize handles), the Menu links editor or the
 *      toolbar; the Menu links editor covers neither the bar nor the selection outline;
 *   2. wherever the canvas is scrolled, a block clicked in the middle of the view gets its section's bar inside the
 *      canvas (never placed below a section whose bottom is out of view), still covering nothing;
 *      On the website sample in a 1440x960 window, a selected block's bar shows in the canvas too;
 *   3. the tooltips of the bar's name, a colour and "Try another layout" say what they name and stay inside the window,
 *      also with the side panel hidden and the bar at the window's right edge.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-10-chrome-overlap/
 * (`SHOT_BEFORE=1` takes the before shots on the old build).
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, useShots, shoot, boxOf, tools, laidOut, selectBlock } = require('./editor-server.cjs');
const { join } = require('node:path');
const { scrollTo, setWidth } = require('./section-reading.cjs');

useShots('builder-10-chrome-overlap');

const CHROME = '.chrome-outline, .chrome-tab, .chrome-caption, .chrome .plus, .resize-edge, .resize-dot';

/** The bar's box, every drawn block, the selection chrome, the Menu links editor, the toolbar and the canvas. */
const geometry = (page) => page.evaluate((chromeSel) => {
  const R = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
  const shown = (el) => el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
  const canvas = document.querySelector('[data-testid=canvas]');
  const c = R(canvas);
  const barEl = document.querySelector('[data-testid=section-bar]');
  const named = (sel, label) => [...document.querySelectorAll(sel)].filter(shown).map((el) => ({ ...R(el), label: label(el) }));
  return {
    canvas: { left: c.left, top: c.top, right: c.left + canvas.clientWidth, bottom: c.top + canvas.clientHeight },
    bar: shown(barEl) ? R(barEl) : null,
    where: document.querySelector('[data-testid=section-anchor]')?.dataset.where ?? '',
    name: document.querySelector('[data-testid=section-bar-name]')?.textContent ?? '',
    blocks: named('[data-testid=page] .lp-box', (el) => `block ${el.dataset.block}`),
    chrome: named(chromeSel, (el) => el.className),
    outline: named('.chrome-outline', () => 'outline'),
    editor: named('.menu-editor', () => 'Menu links editor'),
    toolbar: named('.toolbar', () => 'toolbar'),
    zoom: document.querySelector('[data-testid=zoom]')?.textContent ?? '',
  };
}, CHROME);

const fmt = (r) => r ? `[${[r.left, r.top, r.right, r.bottom].map(Math.round).join(',')}]` : 'none';
const overlaps = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

/** Fails if the bar is missing, off the canvas, or covers a block or chrome, or the menu editor covers the bar or outline. */
function expectClear(g, where) {
  expect(g.bar, `${where}: no section bar`);
  const b = g.bar;
  const inCanvas = b.left >= g.canvas.left - 1 && b.right <= g.canvas.right + 1 && b.top >= g.canvas.top - 1 && b.bottom <= g.canvas.bottom + 1;
  expect(inCanvas, `${where}: bar ${fmt(b)} (${g.where}) is not inside the canvas ${fmt(g.canvas)}`);
  for (const o of [...g.blocks, ...g.chrome, ...g.editor, ...g.toolbar]) {
    expect(!overlaps(b, o), `${where}: bar ${fmt(b)} (${g.where}) covers ${o.label} ${fmt(o)}`);
  }
  for (const e of g.editor) {
    for (const o of g.outline) expect(!overlaps(e, o), `${where}: the Menu links editor ${fmt(e)} covers the selection outline ${fmt(o)}`);
  }
  return `${g.name} ${g.where} ${fmt(b)}`;
}

/** Selects the block that starts the given part of the page and moves the pointer off the canvas. */
async function select(page, part) {
  if (part === 'top') {
    await scrollTo(page, 0);
    await boxOf(page, 'site-top').click({ position: { x: 4, y: 4 } });
    await page.locator('[data-testid=menu-editor]').waitFor();
  } else {
    const groups = page.locator('[data-testid=outline-section]');
    const group = part === 'footer' ? groups.last() : groups.nth(2);
    await group.locator('[data-testid=outline-item]').first().click();
    await page.locator('[data-testid=selection]').waitFor();
  }
  await page.mouse.move(2, 890);
  await settled(page);
}

/** Fails unless the tooltip shown on hovering `testid` (the bar itself: its own padding) says `text` and is inside the window. */
async function expectTipInside(page, testid, text, where) {
  await page.mouse.move(2, 2);
  await page.getByTestId('tip').waitFor({ state: 'detached', timeout: 3000 });
  const target = page.getByTestId(testid).first();
  const box = await target.boundingBox();
  const rail = testid === 'section-bar' && box.width < 40;
  await target.hover(testid === 'section-bar' ? { position: rail ? { x: box.width / 2, y: 3 } : { x: 5, y: box.height / 2 } } : undefined);
  await page.getByTestId('tip').filter({ hasText: text }).waitFor({ state: 'visible', timeout: 3000 }).catch(() => undefined);
  const got = await page.evaluate(() => {
    const el = document.querySelector('[data-testid=tip]');
    if (!el || getComputedStyle(el).visibility === 'hidden') return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: el.textContent, w: innerWidth, h: innerHeight };
  });
  expect(got, `${where}: no tooltip on ${testid}`);
  expect(got.text === text, `${where}: the tooltip on ${testid} says "${got.text}", not "${text}"`);
  const inside = got.left >= 0 && got.top >= 0 && got.right <= got.w && got.bottom <= got.h;
  expect(inside, `${where}: the tooltip "${got.text}" ${fmt(got)} on ${testid} runs out of the ${got.w}x${got.h} window`);
  return `${testid} ${fmt(got)}`;
}

/** The tooltips of "Try another layout", a colour and the bar's name, each checked inside the window. */
async function expectTips(page, where) {
  const name = await page.getByTestId('section-bar-name').textContent();
  const swatch = await page.getByTestId('swatch-accent').getAttribute('aria-label');
  const got = [];
  for (const [id, text] of [['try-another', 'Try another layout'], ['swatch-accent', swatch], ['section-bar', name]]) got.push(await expectTipInside(page, id, text, where));
  return got.join('; ');
}

/** Hovers "Try another layout" and saves a screenshot with its tooltip showing (`shoot` moves the pointer away). */
async function shootTip(page, name) {
  await page.mouse.move(2, 2);
  await page.getByTestId('try-another').hover();
  await page.getByTestId('tip').waitFor({ state: 'visible', timeout: 3000 }).catch(() => undefined);
  await page.screenshot({ path: join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-10-chrome-overlap', name), animations: 'disabled', caret: 'hide' });
}

/** Clicks, without scrolling, the drawn block under the middle of the canvas's view; returns its id. */
async function clickMiddle(page) {
  const id = await page.evaluate(() => {
    const c = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
    const y = c.top + c.height / 2;
    const boxes = [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.top <= y && r.bottom >= y && r.width > 0).sort((a, b) => a.r.width * a.r.height - b.r.width * b.r.height);
    return boxes[0]?.el.dataset.block ?? '';
  });
  if (id === '') return '';
  const box = await boxOf(page, id).boundingBox();
  await page.mouse.click(box.x + 4, box.y + 4);
  await page.locator('[data-testid=selection]').waitFor();
  await page.mouse.move(2, 890);
  await settled(page);
  return id;
}

async function fresh(page, url) {
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
}

async function main() {
  const { url, stop } = await startEditor();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1180, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  const before = process.env.SHOT_BEFORE === '1';
  const tag = (name) => (before ? `before-${name}` : name);
  try {
    await fresh(page, url);
    for (const part of ['top', 'middle', 'footer']) {
      await step(`in a 1180 px window with the ${part} selected, the bar covers no block and no chrome`, async () => {
        await select(page, part);
        const g = await geometry(page);
        await shoot(page, tag(`window-1180-${part}.png`));
        return expectClear(g, `1180 window, ${part}`);
      });
    }

    await step('in a 1180 px window the bar\'s tooltips stay inside the window', async () => {
      await select(page, 'top');
      await shootTip(page, tag('tip-1180.png'));
      return expectTips(page, '1180 window');
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await settled(page);
    for (const w of [390, 820, 1180, 1440]) {
      await step(`at page width ${w} the bar covers no block and no chrome, top, middle and footer`, async () => {
        await setWidth(page, w);
        const got = [];
        for (const part of ['top', 'middle', 'footer']) {
          await select(page, part);
          const g = await geometry(page);
          if (part === 'top') await shoot(page, tag(`width-${w}-top.png`));
          got.push(expectClear(g, `${w} px, ${part}`));
        }
        return got.join(' | ');
      });
    }

    await step('wherever the canvas is scrolled, the bar of a block clicked mid-view shows in the canvas and covers nothing', async () => {
      const got = [];
      for (const w of [820, 1180, 1440]) {
        await setWidth(page, w);
        const end = await page.getByTestId('canvas').evaluate((el) => el.scrollHeight - el.clientHeight);
        for (let y = 0; y <= end; y += 200) {
          await page.keyboard.press('Escape');
          await scrollTo(page, y);
          const id = await clickMiddle(page);
          if (id === '') continue;
          got.push(`${w}@${y}: ${id} ${expectClear(await geometry(page), `${w} px scrolled to ${y}, ${id}`)}`);
        }
      }
      expect(got.length >= 12, `only ${got.length} scroll stops had a block mid-view`);
      return `${got.length} stops: ${got.join(' | ')}`;
    });

    await step('zoomed out to 18% or less, the bar covers no block and no chrome, top, middle and footer', async () => {
      await setWidth(page, 1440);
      for (let i = 0; i < 12 && parseInt((await geometry(page)).zoom, 10) > 18; i++) await page.getByTestId('zoom-out').click();
      await settled(page);
      const got = [];
      for (const part of ['top', 'middle', 'footer']) {
        await select(page, part);
        const g = await geometry(page);
        if (part === 'top') await shoot(page, tag('zoom-18-top.png'));
        got.push(`${g.zoom} ${expectClear(g, `${g.zoom}, ${part}`)}`);
      }
      return got.join(' | ');
    });

    await step('with the side panel hidden and the bar at the window\'s right edge, its tooltips stay inside the window', async () => {
      await page.getByTestId('zoom').click();
      await page.getByTestId('toggle-right').click();
      await settled(page);
      await select(page, 'middle');
      const g = await geometry(page);
      expectClear(g, 'no side panel');
      expect(g.bar.right > 1440 - 60, `the bar ${fmt(g.bar)} is not at the window's right edge`);
      const got = await expectTips(page, 'no side panel');
      await shootTip(page, tag('tip-right-edge.png'));
      return `bar ${g.where} ${fmt(g.bar)}; ${got}`;
    });

    await step('on the website sample in a 1440x960 window, a selected block\'s bar is not placed below its section out of view', async () => {
      await page.getByTestId('toggle-right').click();
      await page.setViewportSize({ width: 1440, height: 960 });
      await tools(page);
      await page.getByTestId('website-page').click();
      if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
      await laidOut(page, 12);
      await scrollTo(page, 0);
      await selectBlock(page, 'w2');
      await page.mouse.move(2, 950);
      await settled(page);
      const g = await geometry(page);
      await shoot(page, tag('website-w2.png'));
      return expectClear(g, 'website sample, w2');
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
