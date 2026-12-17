/**
 * Moving blocks by grabbing them, end to end in a real browser (docs/editor/grid.md, "Moving blocks").
 *
 *   node e2e/builder-05-move.cjs
 *
 * What it checks, on the sample page:
 *   1. A block shows a grab cursor; a click without moving only selects it, a second click opens it for typing.
 *   2. Pressing anywhere on a block and moving lifts it: its outline follows the pointer at the grab offset and the
 *      cursor is "grabbing". Dropping it above a block, below a block, beside a block (snapped) and into another
 *      section moves it there; the verifier finds 0 violations after each, and undo gives the identical layout.
 *   3. An illegal spot (side by side at a 4-column width, or beside a heading) shows a reason and no target; letting
 *      go there sends the block back, and nothing changes. Escape cancels a move.
 *   4. The tab's grip still moves the block, and Alt+Down / Alt+Up move the selected block.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-05-move/;
 * set MOVE_VIDEO=<dir> to also record a clip of the run.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');
const { startEditor, stepper, expect, settled, shoot, useShots, laidOut, verifyNow, outlineIds, selectBlock, boxOf } = require('./editor-server.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-05-move');
useShots('builder-05-move');

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
}

async function verified(page) {
  const result = await verifyNow(page);
  expect(/^Verified: 0 violations/.test(result), `verify: ${result}`);
  await page.getByTestId('tools').click();
  return result;
}

/** Every drawn box's id and position, in page pixels: equal geometry means an identical layout. */
const geometry = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els
  .map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height].join(' ')).sort().join('\n'));

const layer = (page) => page.getByTestId('move-layer').evaluate((el) => ({ ...el.dataset })).catch(() => undefined);

async function undo(page) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
}

/** Presses on `id` and moves to the point `to(targetBox)` returns; returns the move layer's data while held. */
async function lift(page, id, target, to, grab = (b) => ({ x: b.x + b.width / 2, y: b.y + Math.min(b.height / 2, 30) })) {
  const from = await boxOf(page, id).boundingBox();
  const start = grab(from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  const end = to(await boxOf(page, target).boundingBox());
  await page.mouse.move(end.x, end.y, { steps: 12 });
  return { data: await layer(page), start, end, from };
}

const top = (b) => ({ x: b.x + b.width / 2, y: b.y + 3 });
const bottom = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height - 3 });
const rightQuarter = (b) => ({ x: b.x + b.width * 0.9, y: b.y + b.height / 2 });
const leftQuarter = (b) => ({ x: b.x + b.width * 0.1, y: b.y + b.height / 2 });

/** Drops `id` at a legal spot, checks the result and the verifier, then undoes and checks the layout is identical. */
async function moveAndUndo(page, id, target, to, want, check) {
  const before = { order: await outlineIds(page), geometry: await geometry(page) };
  const { data } = await lift(page, id, target, to);
  const label = (await page.getByTestId('snap-label').innerText()).split('\n')[0];
  if (!data || data.verdict !== want) await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(data && data.verdict === want, `verdict ${data && data.verdict} (${data && data.reason}), wanted ${want}`);
  await settled(page);
  const after = await outlineIds(page);
  expect(after.join() !== before.order.join(), `${id} did not move`);
  await check(after, label);
  await verified(page);
  await undo(page);
  expect((await outlineIds(page)).join() === before.order.join(), 'undo did not restore the order');
  expect(await geometry(page) === before.geometry, 'undo did not restore the identical layout');
  return `"${label}" → ${after.join(' ')}; undone to the identical layout`;
}

async function stepClick(page) {
  const box = boxOf(page, 's1');
  await box.hover();
  const cursor = await box.evaluate((el) => getComputedStyle(el).cursor);
  expect(cursor === 'grab', `cursor on a block is ${cursor}`);
  const b = await box.boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + 10);
  expect(await page.getByTestId('selection').getAttribute('data-block-id') === 's1', 'a click did not select the block');
  expect(await page.locator('.lp-editing').count() === 0, 'a first click opened the block for typing');
  await page.mouse.click(b.x + b.width / 2, b.y + 10);
  await page.locator('.lp-editing').waitFor({ timeout: 5_000 });
  await page.keyboard.press('Escape');
  return `cursor ${cursor}; first click selects, second click types`;
}

async function stepLift(page) {
  const { start, from } = await lift(page, 's6', 's3', (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }));
  try {
    const mouse = { x: start.x - 137, y: start.y - 260 };
    await page.mouse.move(mouse.x, mouse.y, { steps: 3 });
    const lifted = await page.getByTestId('move-lift').boundingBox();
    const offset = { x: lifted.x - from.x - (mouse.x - start.x), y: lifted.y - from.y - (mouse.y - start.y) };
    expect(Math.abs(offset.x) < 2 && Math.abs(offset.y) < 2, `the lifted block drifts from the pointer by ${JSON.stringify(offset)}`);
    const data = await layer(page);
    const cursor = await page.evaluate(() => getComputedStyle(document.body).cursor);
    const want = data.verdict === 'blocked' ? 'not-allowed' : 'grabbing';
    expect(cursor === want, `cursor while moving is ${cursor}, verdict ${data.verdict}`);
    await page.screenshot({ path: join(SHOTS, 'move-in-progress.png'), animations: 'disabled', caret: 'hide' });
    return `outline stays at the grab offset; ${data.verdict}, cursor ${cursor}`;
  } finally {
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await settled(page);
  }
}

async function stepIllegal(page, name, id, target, to, reason) {
  const before = { order: await outlineIds(page), geometry: await geometry(page) };
  const { data } = await lift(page, id, target, to);
  expect(data && data.verdict === 'blocked', `verdict ${data && data.verdict}`);
  expect(data.reason === reason, `reason "${data.reason}", wanted "${reason}"`);
  expect(await page.locator('[data-testid=drop-line], [data-testid=snap-ghost], [data-testid=snap-line]').count() === 0, 'a target is shown on an illegal spot');
  expect(await page.getByTestId('snap-label').getAttribute('data-blocked') === 'true', 'the label does not say it is blocked');
  const cursor = await page.evaluate(() => getComputedStyle(document.body).cursor);
  expect(cursor === 'not-allowed', `cursor on an illegal spot is ${cursor}`);
  await page.screenshot({ path: join(SHOTS, `${name}.png`), animations: 'disabled', caret: 'hide' });
  await page.mouse.up();
  await page.getByTestId('snap-back').waitFor({ timeout: 2_000 });
  await settled(page);
  expect((await outlineIds(page)).join() === before.order.join(), 'an illegal drop changed the order');
  expect(await geometry(page) === before.geometry, 'an illegal drop changed the layout');
  return `"${reason}", no target, sent back`;
}

async function stepEscape(page) {
  const before = await outlineIds(page);
  await lift(page, 's3', 's8', bottom);
  expect((await layer(page)).verdict === 'after', 'no target before Escape');
  await page.keyboard.press('Escape');
  expect((await layer(page)).state === 'back', 'Escape did not send the block back');
  await page.mouse.up();
  await settled(page);
  expect((await outlineIds(page)).join() === before.join(), 'Escape still moved the block');
  return 'cancelled, sent back';
}

async function stepGripAndKeys(page) {
  await selectBlock(page, 's12');
  const grip = await page.getByTestId('block-tab-handle').boundingBox();
  const target = top(await boxOf(page, 's9').boundingBox());
  // The grip glyph and name are at the tab's left end; its buttons follow.
  await page.mouse.move(grip.x + 8, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 10 });
  await page.mouse.up();
  await settled(page);
  let order = await outlineIds(page);
  expect(order.indexOf('s12') === order.indexOf('s9') - 1, `the grip did not move s12 above s9: ${order.join(' ')}`);
  await undo(page);
  await selectBlock(page, 's3');
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  const at = (await outlineIds(page)).indexOf('s3');
  await page.keyboard.press('Alt+ArrowDown');
  await settled(page);
  order = await outlineIds(page);
  expect(order.indexOf('s3') === at + 1, `Alt+Down: ${order.join(' ')}`);
  await page.keyboard.press('Alt+ArrowUp');
  await settled(page);
  expect((await outlineIds(page)).indexOf('s3') === at, 'Alt+Up did not move it back');
  const title = await page.getByTestId('block-tab-handle').getAttribute('title');
  expect(/Alt\+↑/.test(title), `the grip's tooltip does not mention Alt+↑: ${title}`);
  return 'grip moved s12 above s9; Alt+Down then Alt+Up';
}

async function run(page, step) {
  await step('a click selects, a second click types; blocks show a grab cursor', () => stepClick(page));
  await step('a lifted block follows the pointer at its grab offset', () => stepLift(page));
  await step('drag by the body above a block', () => moveAndUndo(page, 's8', 's5', top, 'before', (o) => {
    expect(o.indexOf('s8') === o.indexOf('s5') - 1, 's8 is not above s5');
  }));
  await step('drag by the body below a block', () => moveAndUndo(page, 's1', 's3', bottom, 'after', (o) => {
    expect(o.indexOf('s1') === o.indexOf('s3') + 1, 's1 is not below s3');
  }));
  await step('drag by the body beside a block, snapped', () => moveAndUndo(page, 's12', 's1', rightQuarter, 'beside', async (o) => {
    const [a, b] = await Promise.all(['s1', 's12'].map((id) => boxOf(page, id).boundingBox()));
    expect(Math.round(a.y) === Math.round(b.y) && b.x > a.x, 's12 is not beside s1');
    expect(o.indexOf('s12') === o.indexOf('s1') + 1, 'beside did not order s12 after s1');
  }));
  await step('drag by the body into another section', () => moveAndUndo(page, 's3', 's6', bottom, 'after', (o, label) => {
    expect(/ · into the section "Pictures and words/.test(label), `label "${label}"`);
    expect(o.indexOf('s3') > o.indexOf('s4'), 's3 is not in the second section');
  }));
  await step('beside a heading is refused and sent back', () => stepIllegal(page, 'illegal-beside-heading', 's1', 's4', leftQuarter, 'Nothing can sit beside a heading'));
  await step('Escape cancels a move', () => stepEscape(page));
  await step('the grip still moves a block; Alt+Down and Alt+Up move the selected one', () => stepGripAndKeys(page));
  await step('side by side at 4 columns is refused and sent back', async () => {
    await setWidth(page, 390);
    return stepIllegal(page, 'illegal-drop', 's3', 's1', rightQuarter, 'Side by side needs 8 or more columns; widen the page');
  });
}

async function main() {
  console.log('Builder 05: moving blocks');
  mkdirSync(SHOTS, { recursive: true });
  const editor = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    // Tall enough that the whole sample page is on screen at the fitted scale: a move never needs to scroll.
    const viewport = { width: 1440, height: 2000 };
    const video = process.env.MOVE_VIDEO ? { dir: process.env.MOVE_VIDEO, size: { width: 720, height: 1000 } } : undefined;
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, recordVideo: video });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await page.goto(`${editor.url}/?sample=engine&w=1315&all=1`, { waitUntil: 'load' });
    await laidOut(page, 13);
    await run(page, step);
    await shoot(page, 'after.png', page.getByTestId('canvas'));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
    await context.close();
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `${failed} of ${results.length} steps failed.` : `All ${results.length} steps passed.`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
