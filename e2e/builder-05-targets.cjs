/**
 * Every legal target of a move, shown at once, and the reflow preview (docs/editor/grid.md, "Moving blocks").
 *
 *   node e2e/builder-05-targets.cjs
 *
 * What it checks, on the sample page at 1315 px:
 *   1. At rest nothing is drawn: no target map, no preview.
 *   2. When a move starts, every legal target is drawn: one line per place between blocks except the two that
 *      leave the block where it is, and both sides of every other non-heading block. The counts are worked out here
 *      from the drawn page, independently of the editor's model, and must equal what the editor shows; each
 *      section gets a faint column grid.
 *   3. Moving over a slot, a beside spot and a slot in another section makes that target the active one; after a
 *      short rest the solved page is previewed, and dropping there gives exactly the previewed boxes and 0
 *      violations. Undo gives the identical layout.
 *   4. Over an illegal spot nothing is active and nothing is previewed; at 390 px (4 columns) only slots are shown.
 *   5. After a drop and after Escape no target or preview is left.
 * Screenshots go to docs/layout/e2e-screenshots/builder-05-targets/; MOVE_VIDEO=<dir> also records a clip.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');
const { startEditor, stepper, expect, settled, shoot, useShots, laidOut, verifyNow, outlineIds, boxOf } = require('./editor-server.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-05-targets');
useShots('builder-05-targets');

const drawn = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els.map((el) => ({
  id: el.dataset.block, kind: el.dataset.kind, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: parseFloat(el.style.width), h: parseFloat(el.style.height),
})));
const geometry = async (page) => (await drawn(page)).map((b) => `${b.id} ${b.x} ${b.y} ${b.w} ${b.h}`).sort().join('\n');
const count = (page, id) => page.getByTestId(id).count();
const cuesLeft = async (page) => (await count(page, 'target-map')) + (await count(page, 'move-preview')) + (await count(page, 'drop-slot')) + (await count(page, 'drop-spot'));

/** Presses `id` at its middle, or at its left quarter where the section bar (R57, at the section's top right) covers the middle. */
async function press(page, id) {
  const b = await boxOf(page, id).boundingBox();
  const y = b.y + Math.min(b.height / 2, 30);
  const covered = await page.evaluate(([x, py]) => document.elementFromPoint(x, py)?.closest('.section-anchor') != null, [b.x + b.width / 2, y]);
  const start = { x: b.x + b.width / (covered ? 4 : 2), y };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 6, start.y + 6, { steps: 2 });
}

async function to(page, target, point) {
  const p = point(await boxOf(page, target).boundingBox());
  await page.mouse.move(p.x, p.y, { steps: 8 });
}

const top = (b) => ({ x: b.x + b.width / 2, y: b.y + 3 });
const bottom = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height - 3 });
const rightQuarter = (b) => ({ x: b.x + b.width * 0.85, y: b.y + b.height / 2 });
const leftQuarter = (b) => ({ x: b.x + b.width * 0.1, y: b.y + b.height / 2 });

/** The targets worked out from the drawn page alone: the expected counts for moving `id`. */
async function expected(page, id, wide) {
  const boxes = await drawn(page);
  const order = await outlineIds(page);
  const subject = boxes.find((b) => b.id === id);
  const others = boxes.filter((b) => b.id !== id && b.kind !== 'heading');
  const sections = boxes.filter((b) => b.kind === 'heading').length + (boxes.find((b) => b.id === order[0])?.kind === 'heading' ? 0 : 1);
  return { slots: order.length + 1 - 2, besides: wide && subject.kind !== 'heading' ? 2 * others.length : 0, sections };
}

async function stepRest(page) {
  expect((await cuesLeft(page)) === 0, 'targets are drawn at rest');
  return 'no targets, no preview';
}

async function stepStart(page, id, wide, shot) {
  const want = await expected(page, id, wide);
  await press(page, id);
  try {
    await page.getByTestId('target-map').waitFor({ timeout: 2_000 });
    const got = { slots: await count(page, 'drop-slot'), besides: await count(page, 'drop-spot'), sections: await count(page, 'cue-band') };
    const total = Number(await page.getByTestId('target-map').getAttribute('data-total'));
    expect(JSON.stringify(got) === JSON.stringify(want), `shown ${JSON.stringify(got)}, worked out ${JSON.stringify(want)}`);
    expect(total === got.slots + got.besides, `the model lists ${total} targets, ${got.slots + got.besides} are drawn`);
    if (shot) await page.screenshot({ path: join(SHOTS, shot), animations: 'disabled', caret: 'hide' });
    return `${got.slots} slots, ${got.besides} beside spots, ${got.sections} section grids (= model's ${total})`;
  } finally {
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await settled(page);
  }
}

/** Moves `id` over a target, waits for the preview, drops, and checks the page is the preview; then undoes. */
async function stepTarget(page, id, target, point, want, shot) {
  const before = await geometry(page);
  await press(page, id);
  await to(page, target, point);
  const active = page.locator('[data-active=true]');
  const key = await active.getAttribute('data-key', { timeout: 2_000 });
  expect(want.test(key), `active target ${key}`);
  expect(await active.count() === 1, 'more than one target is active');
  await page.locator(`[data-testid=move-preview][data-key="${key}"]`).waitFor({ timeout: 5_000 });
  const ms = await page.getByTestId('move-preview').getAttribute('data-ms');
  const preview = await page.getByTestId('preview-box').evaluateAll((els) => els.map((el) => `${el.dataset.id} ${el.dataset.x} ${el.dataset.y} ${el.dataset.w} ${el.dataset.h}`).sort().join('\n'));
  if (shot) await page.screenshot({ path: join(SHOTS, shot), animations: 'disabled', caret: 'hide' });
  await page.mouse.up();
  await settled(page);
  await page.waitForTimeout(300);
  expect((await cuesLeft(page)) === 0, 'targets are left after the drop');
  const after = await geometry(page);
  expect(after !== before, `${id} did not move`);
  expect(after === preview, `the drop differs from the preview:\n${after}\n---\n${preview}`);
  const result = await verifyNow(page);
  expect(/^Verified: 0 violations/.test(result), `verify: ${result}`);
  await page.getByTestId('tools').click();
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
  expect(await geometry(page) === before, 'undo did not restore the identical layout');
  return `${key} active; preview in ${ms} ms equals the dropped layout; 0 violations; undone`;
}

async function stepIllegal(page) {
  await press(page, 's1');
  try {
    await to(page, 's4', leftQuarter);
    expect((await page.getByTestId('move-layer').getAttribute('data-verdict')) === 'blocked', 'beside a heading is not blocked');
    await page.waitForTimeout(400);
    expect(await page.locator('[data-active=true]').count() === 0, 'a target is active on an illegal spot');
    expect(await count(page, 'move-preview') === 0, 'a preview is drawn on an illegal spot');
    expect(await count(page, 'drop-slot') > 0, 'the legal targets are not shown any more');
    return 'nothing active, no preview, the legal targets stay faint';
  } finally {
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await settled(page);
    await page.waitForTimeout(300);
    expect((await cuesLeft(page)) === 0, 'targets are left after Escape');
  }
}

async function run(page, step) {
  await step('nothing is drawn at rest', () => stepRest(page));
  await step('a move shows every legal target at once', () => stepStart(page, 's6', true, 'drag-start-all-targets.png'));
  await step('a heading can only go between blocks', () => stepStart(page, 's4', true));
  await step('over a slot: active, previewed, dropped as previewed', () => stepTarget(page, 's8', 's5', top, /^slot:/));
  await step('over a beside spot: active, previewed, dropped as previewed', () => stepTarget(page, 's12', 's1', rightQuarter, /^beside:s1:right$/, 'hovering-beside.png'));
  await step('into another section: active, previewed, dropped as previewed', () => stepTarget(page, 's3', 's6', bottom, /^slot:/));
  await step('an illegal spot activates nothing; Escape clears every target', () => stepIllegal(page));
  await step('at 4 columns only the places between blocks are shown', async () => {
    await page.getByTestId('width-input').fill('390');
    await page.getByTestId('width-input').press('Enter');
    await settled(page);
    return stepStart(page, 's6', false, 'narrow-targets.png');
  });
  await step('nothing is left at rest', () => stepRest(page));
}

async function main() {
  console.log('Builder 05: every legal target of a move');
  mkdirSync(SHOTS, { recursive: true });
  const editor = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    const video = process.env.MOVE_VIDEO ? { dir: process.env.MOVE_VIDEO, size: { width: 720, height: 1000 } } : undefined;
    const context = await browser.newContext({ viewport: { width: 1440, height: 2000 }, deviceScaleFactor: 1, recordVideo: video });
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
