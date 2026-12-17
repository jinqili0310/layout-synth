/**
 * The outline grouped by section (G2): section rows with their blocks nested under them, selecting a section,
 * "+ New section" between sections on the canvas and "Add block" at the end of each section. Checks, at 1315 px:
 *   1. The outline's sections are the page's: the site's top first and its footer last (shared, no "Add block"),
 *      every other section opened by its heading (or "Intro" before the first one), every block listed once, in
 *      page order, under its own section.
 *   2. Clicking a section row selects the section: a frame around exactly its blocks, its name on the section bar,
 *      no block selected; a swatch colours that section (its band matches the frame, its dot in the outline); no gap
 *      reaches into the frame; Escape and selecting a block clear it.
 *   3. "+ New section" sits at every section boundary and after the last section; hovering one draws its line; a
 *      click opens a section with a new heading right there (above the footer at the end), typing names it, Verify
 *      passes, and one undo gives back the identical outline and layout.
 *   4. "Add block" (in the outline, and on the selected section's frame) adds the next block at the end of that
 *      section; Verify passes and one undo gives back the identical outline and layout.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-outline/.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');
const { startEditor, stepper, expect, settled, useShots, laidOut, panelTab, outlineIds, verifyNow, selectBlock } = require('./editor-server.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-outline');
useShots('builder-07-outline');
const shot = (page, name) => page.screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });
const TOP = 'site-top';
const FOOTER = 'site-footer';

/** The outline's sections: key, shared, name and block ids, as drawn. */
const groups = (page) => page.getByTestId('outline-section').evaluateAll((els) => els.map((el) => ({
  key: el.dataset.section,
  shared: el.dataset.shared === 'true',
  name: el.querySelector('.outline-section .ellipsis')?.textContent ?? '',
  ids: [...el.querySelectorAll('[data-testid=outline-item]')].map((i) => i.dataset.blockId),
  adds: el.querySelectorAll('[data-testid=section-add]').length,
})));

/** The page's block ids and every drawn box's rectangle: what one undo must give back exactly. */
const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  ids: [...document.querySelectorAll('[data-testid=outline-item]')].map((el) => el.dataset.blockId),
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height, el.textContent]),
}));

const rectOf = (locator) => locator.evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
const inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
const boxRects = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els.map((el) => {
  const r = el.getBoundingClientRect();
  return { id: el.dataset.block, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}));

async function undoOnce(page, before, name) {
  await page.keyboard.press('Escape');
  await page.getByTestId('undo').click();
  await settled(page);
  expect((await fingerprint(page)) === before, `${name}: one undo did not give back the identical outline and layout`);
}

async function stepGroups(page) {
  await panelTab(page, 'style');
  await page.getByTestId('site-top').check();
  await page.getByTestId('site-footer').check();
  await settled(page);
  const list = await groups(page);
  const ids = await outlineIds(page);
  expect(JSON.stringify(list.flatMap((g) => g.ids)) === JSON.stringify(ids), 'every block once, in page order');
  expect(list[0]?.key === TOP && list[0].shared && list[0].adds === 0, `first section ${JSON.stringify(list[0])}`);
  const last = list[list.length - 1];
  expect(last?.key === FOOTER && last.shared && last.adds === 0, `last section ${JSON.stringify(last)}`);
  for (const g of list.slice(1, -1)) {
    expect(!g.shared && g.adds === 1, `section ${g.key} has one Add block`);
    expect(g.key === 'start' ? g.name === 'Intro' : g.ids[0] === g.key, `section ${g.key} opens with its heading`);
  }
  await shot(page, 'outline.png');
  return `${list.length} sections: ${list.map((g) => g.name).join(' · ')}`;
}

async function stepSelect(page) {
  const list = await groups(page);
  const target = list[2];
  expect(target !== undefined, 'a second page section');
  await page.locator(`[data-testid=outline-section][data-section="${target.key}"] [data-testid=outline-section-row]`).click();
  const frame = page.locator(`[data-testid=section-frame][data-section="${target.key}"]`);
  await frame.waitFor();
  await page.waitForTimeout(150);
  expect((await page.getByTestId('selection').count()) === 0, 'no block selected');
  const barName = await page.getByTestId('section-bar-name').innerText();
  expect(barName === `Section · ${target.name}`, `section bar: ${barName}`);
  const f = await rectOf(frame);
  for (const box of await boxRects(page)) {
    if (target.ids.includes(box.id)) expect(inside(box, f), `${box.id} inside the frame`);
    else expect(!overlap(box, f), `${box.id} of another section is outside the frame`);
  }
  await page.getByTestId('swatch-accent').click();
  await settled(page);
  const band = await rectOf(page.locator('[data-testid=band][data-tone=accent]'));
  expect(Math.abs(band.top - f.top) <= 1 && Math.abs(band.bottom - f.bottom) <= 1, `band ${JSON.stringify(band)} vs frame ${JSON.stringify(f)}`);
  const dots = await page.locator('[data-testid=outline-section] .tone-dot').evaluateAll((els) => els.map((el) => el.dataset.tone));
  expect(dots.filter((t) => t === 'accent').length === 1 && dots[2] === 'accent', `dots ${dots}`);
  const hits = await page.locator('.gap-hit').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }));
  const into = hits.filter((h) => overlap(h, f)).length;
  expect(into === 0, `${into} of ${hits.length} gap hit zones reach into the frame`);
  await shot(page, 'section-selected.png');
  await page.keyboard.press('Escape');
  expect((await page.getByTestId('section-frame').count()) === 0, 'Escape clears the section');
  await page.locator(`[data-testid=outline-section][data-section="${target.key}"] [data-testid=outline-section-row]`).click();
  await frame.waitFor();
  await selectBlock(page, target.ids[1] ?? target.key);
  expect((await page.getByTestId('section-frame').count()) === 0, 'selecting a block clears the section');
  return `"${target.name}": frame holds its ${target.ids.length} blocks, accent band matches it, ${hits.length} gap zones stay out`;
}

/** Clicks "+ New section" at `before` (a section key, or "end"); returns the new heading's id. */
async function openSection(page, before) {
  const ids = await outlineIds(page);
  await page.locator(`[data-testid=new-section][data-before="${before}"]`).click();
  await page.getByTestId('inline-editor').waitFor();
  await settled(page);
  const added = (await outlineIds(page)).filter((id) => !ids.includes(id));
  expect(added.length === 1, `one block added: ${added}`);
  return added[0];
}

async function stepNewSection(page) {
  const list = await groups(page);
  const own = list.filter((g) => !g.shared);
  expect((await page.getByTestId('new-section').count()) === own.length + 1, 'a "+" above every section and after the last');
  const target = own[1];
  const plus = page.locator(`[data-testid=new-section][data-before="${target.key}"]`);
  await page.keyboard.press('Escape');
  await plus.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await plus.hover();
  await page.waitForTimeout(250);
  const opacity = await page.locator(`.new-section[data-before="${target.key}"] .new-section-line`).evaluate((el) => getComputedStyle(el).opacity);
  expect(opacity === '1', `hover line opacity ${opacity}`);
  await shot(page, 'new-section-hover.png');
  const before = await fingerprint(page);
  const id = await openSection(page, target.key);
  const after = await groups(page);
  const at = after.findIndex((g) => g.key === id);
  expect(at >= 0 && after[at].ids.join() === id && after[at + 1]?.key === target.key, `new section ${id} right above ${target.key}`);
  await undoOnce(page, before, 'new section');
  await openSection(page, target.key);
  await page.keyboard.type('Our story');
  await page.keyboard.press('Escape');
  await settled(page);
  const named = (await groups(page)).find((g) => g.name === 'Our story');
  expect(named !== undefined, 'the section is named after its heading');
  await shot(page, 'new-section-typed.png');
  const end = await fingerprint(page);
  const last = await openSection(page, 'end');
  const ids = await outlineIds(page);
  expect(ids.indexOf(last) === ids.indexOf(FOOTER) - 1, 'the last "+" opens a section above the footer');
  await undoOnce(page, end, 'new last section');
  const verified = await verifyNow(page);
  expect(/Verified: 0 violations/.test(verified), verified);
  return `${own.length + 1} spots; new section above "${target.name}" and above the footer, each one undo; ${verified}`;
}

async function stepAddBlock(page) {
  const own = (await groups(page)).filter((g) => !g.shared);
  const first = own[0];
  const before = await fingerprint(page);
  await page.locator(`[data-testid=section-add][data-section="${first.key}"]`).click();
  await page.getByTestId('insert-line').waitFor();
  await page.getByTestId('add-text').click();
  await page.getByTestId('inline-editor').waitFor();
  await page.keyboard.type('Doors open at nine.');
  await page.keyboard.press('Escape');
  await settled(page);
  const grown = (await groups(page)).find((g) => g.key === first.key);
  const added = grown.ids[grown.ids.length - 1];
  expect(!first.ids.includes(added) && grown.ids.length === first.ids.length + 1, `outline: added ${added} last in ${first.key}`);
  const second = own[1];
  await page.locator(`[data-testid=outline-section][data-section="${second.key}"] [data-testid=outline-section-row]`).click();
  await page.getByTestId('section-frame-add').click();
  await page.getByTestId('add-divider').click();
  await settled(page);
  const g2 = (await groups(page)).find((g) => g.key === second.key);
  expect(g2.ids.length === second.ids.length + 1 && !second.ids.includes(g2.ids[g2.ids.length - 1]), 'canvas: the divider is last in its section');
  await shot(page, 'add-block.png');
  const verified = await verifyNow(page);
  expect(/Verified: 0 violations/.test(verified), verified);
  const mid = await groups(page);
  await page.keyboard.press('Escape');
  await page.getByTestId('undo').click();
  await settled(page);
  expect(JSON.stringify((await groups(page)).find((g) => g.key === second.key).ids) === JSON.stringify(second.ids), 'one undo removes the divider');
  await page.getByTestId('undo').click();
  await page.getByTestId('undo').click();
  await settled(page);
  expect((await fingerprint(page)) === before, 'undo gives back the identical outline and layout');
  return `text last in "${first.name}", divider last in "${second.name}" (${mid.length} sections); ${verified}`;
}

async function main() {
  const { results, step } = stepper();
  mkdirSync(SHOTS, { recursive: true });
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await page.goto(`${editor.url}?sample=engine&w=1315&all=1`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await laidOut(page, (await outlineIds(page)).length);
    await step('the outline groups the blocks by section', () => stepGroups(page));
    await step('selecting a section frames it and its colour applies to it', () => stepSelect(page));
    await step('"+ New section" opens a section at a boundary, one undo step', () => stepNewSection(page));
    await step('"Add block" adds at the end of a section', () => stepAddBlock(page));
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
