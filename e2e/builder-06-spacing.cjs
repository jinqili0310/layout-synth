/**
 * Spacing as small blocks, end to end in a real browser (docs/editor/spacing.md).
 *
 *   node e2e/builder-06-spacing.cjs
 *
 * What it checks, on the sample page (golden proportion, 1315 px):
 *   1. At rest no gap is drawn: no chip and no label.
 *   2. Resting on a row gap outlines that one gap, with no label. Selecting it (click) lights every row gap (they move
 *      together) and labels it with its size, its step on the spacing scale and how it relates to the other roles.
 *   3. Dragging a row gap goes through steps of the spacing scale only; once the pointer rests the solved page is
 *      previewed, and dropping there gives exactly the previewed boxes, with 0 violations. Undo gives the identical
 *      layout, and no chip is left after the drop.
 *   4. A refused step (a row gap larger than the section gap, a margin in the pinned 8-column window) names its
 *      reason, and letting go there changes nothing. Escape cancels a drag.
 *   5. A click selects a gap: the Style tab's ladder marks its role and relations; Alt+Up / Alt+Down step it, the
 *      ladder's buttons too, and the spacing reads "Custom" until it is a preset again.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-06-spacing/;
 * set SPACING_VIDEO=<dir> to also record a clip of the run.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');
const { startEditor, stepper, expect, settled, useShots, laidOut, verifyNow } = require('./editor-server.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-06-spacing');
useShots('builder-06-spacing');
const GOLDEN = [8, 16, 24, 32, 56, 88, 144];

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
}

const count = (page, id) => page.getByTestId(id).count();

/** Every drawn box's id and position, in page pixels: equal geometry means an identical layout. */
const geometry = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els
  .map((el) => [el.dataset.block, ...['left', 'top', 'width', 'height'].map((k) => parseFloat(el.style[k]))].join(' ')).sort().join('\n'));

const shot = (page, name) => page.screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });

async function rest(page) {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(350);
}

async function undo(page) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
}

/** The hit zone of a gap, and the screen pixels per page pixel along its axis. */
async function gapAt(page, selector) {
  const hit = page.locator(`[data-testid=gap-hit]${selector}`).first();
  const box = await hit.boundingBox();
  const data = await hit.evaluate((el) => ({ ...el.dataset }));
  const scale = Number(await page.getByTestId('page').getAttribute('data-scale'));
  return { hit, box, data, scale, center: { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 120) } };
}

/** Rests the pointer on a gap until its handle shows, then puts it on the handle (only the handle drags); returns where. */
async function toHandle(page, gap) {
  await page.mouse.move(gap.center.x, gap.center.y);
  const handle = page.locator(`[data-testid=gap-handle][data-key="${gap.data.key}"]`);
  await handle.waitFor({ timeout: 2_000 });
  const h = await handle.boundingBox();
  const at = { x: h.x + h.width / 2, y: h.y + h.height / 2 };
  await page.mouse.move(at.x, at.y);
  return at;
}

const focusChip = (page) => page.locator('[data-testid=gap-chip].focus');
const label = (page) => page.getByTestId('gap-label');

/** Presses on a row gap and moves down by `by` page pixels in small steps; returns the values seen on the way. */
async function dragRowGap(page, by) {
  const gap = await gapAt(page, '[data-role=rowGap]');
  const at = await toHandle(page, gap);
  await page.mouse.down();
  const seen = [];
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(at.x, at.y + (by * gap.scale * i) / steps);
    if (await label(page).count()) seen.push(Number(await focusChip(page).getAttribute('data-value')));
  }
  return { gap, seen };
}

async function stepRest(page) {
  await rest(page);
  const drawn = (await count(page, 'gap-chip')) + (await count(page, 'gap-label')) + (await count(page, 'gap-preview'));
  expect(drawn === 0, `${drawn} gap cues drawn at rest`);
  const hits = await count(page, 'gap-hit');
  expect(hits > 0, 'no gap can be grabbed');
  return `nothing drawn; ${hits} gaps can be grabbed`;
}

async function stepHover(page) {
  const gap = await gapAt(page, '[data-role=rowGap]');
  await page.mouse.move(gap.center.x, gap.center.y);
  await page.locator('[data-testid=gap-hover][data-shown="1"]').waitFor({ timeout: 2_000 });
  const chips = await count(page, 'gap-chip');
  expect(chips === 0 && (await count(page, 'gap-label')) === 0, `resting on a gap drew ${chips} relatives or a label`);
  await shot(page, 'hover-one.png');
  await gap.hit.click();
  await focusChip(page).waitFor({ timeout: 2_000 });
  const rows = await page.locator('[data-testid=gap-hit][data-role=rowGap]').count();
  const lit = await page.locator('[data-testid=gap-chip][data-role=rowGap]').count();
  expect(lit === rows, `${lit} row gaps lit, ${rows} on the page`);
  expect(await page.locator('[data-testid=gap-chip]:not([data-role=rowGap])').count() === 0, 'another role is lit');
  const text = await label(page).innerText();
  expect(/^Row gap 24 px · step 3 · .*section gap/.test(text), `label: ${text}`);
  await shot(page, 'select-relations.png');
  await page.keyboard.press('Escape');
  await rest(page);
  expect(await count(page, 'gap-chip') === 0, 'relatives are left after Escape');
  return `resting: one outline, no label; selected: ${lit} row gaps lit, "${text}"`;
}

async function stepDrag(page) {
  const before = await geometry(page);
  const { seen } = await dragRowGap(page, 10);
  const values = [...new Set(seen)];
  expect(values.every((v) => GOLDEN.includes(v)), `off-scale sizes ${values.join(', ')}`);
  expect(values.includes(32) && values.every((v) => v === 24 || v === 32), `steps seen from 24 px: ${values.join(', ')}`);
  expect(await label(page).getAttribute('data-verdict') === 'ok', 'the step is refused');
  await page.getByTestId('gap-preview').waitFor({ timeout: 5_000 });
  const preview = await page.getByTestId('preview-box').evaluateAll((els) => els.map((el) => `${el.dataset.id} ${el.dataset.x} ${el.dataset.y} ${el.dataset.w} ${el.dataset.h}`).sort().join('\n'));
  await shot(page, 'mid-drag.png');
  await page.mouse.up();
  await settled(page);
  await rest(page);
  expect(await count(page, 'gap-chip') === 0, 'chips are left after the drop');
  const after = await geometry(page);
  expect(after !== before, 'the drop changed nothing');
  expect(after === preview, `the drop differs from the preview:\n${after}\n---\n${preview}`);
  const result = await verifyNow(page);
  expect(/^Verified: 0 violations/.test(result), `verify: ${result}`);
  await page.getByTestId('tools').click();
  await undo(page);
  expect(await geometry(page) === before, 'undo did not restore the identical layout');
  return `sizes seen ${values.join(' → ')} px; dropped as previewed; ${result.split('\n')[0]}; undone`;
}

async function stepBlocked(page) {
  const before = await geometry(page);
  const { seen } = await dragRowGap(page, 70);
  const text = await label(page).innerText({ timeout: 2_000 }).catch(() => { throw new Error(`no label on a long drag; sizes seen ${seen.join(',')}`); });
  expect(await label(page).getAttribute('data-verdict') === 'blocked', `not refused: ${text}`);
  expect(text === "A section gap can't be smaller than the row gap", `reason: ${text}`);
  expect(await count(page, 'gap-preview') === 0, 'a refused step is previewed');
  await shot(page, 'blocked-step.png');
  await page.mouse.up();
  await settled(page);
  expect(await geometry(page) === before, 'a refused drop changed the layout');
  await dragRowGap(page, 10);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await settled(page);
  expect(await geometry(page) === before, 'Escape still changed the layout');
  await setWidth(page, 800);
  const margin = await gapAt(page, '[data-role=margin]');
  const m = await toHandle(page, margin);
  await page.mouse.down();
  await page.mouse.move(m.x + 30, m.y, { steps: 6 });
  const pinned = await label(page).innerText({ timeout: 2_000 }).catch(() => { throw new Error('no label on the margin at 800 px ' + JSON.stringify([margin.box, m])); });
  expect(/^Fixed between 560 and 1023 px by the 8-column window$/.test(pinned), `margin at 800 px: ${pinned}`);
  await page.mouse.up();
  await setWidth(page, 1315);
  await rest(page);
  expect(await geometry(page) === before, 'the pinned margin moved');
  return `"${text}"; "${pinned}"; Escape cancels`;
}

async function stepSelectAndKeys(page) {
  const before = await geometry(page);
  const gap = await gapAt(page, '[data-role=rowGap]');
  await gap.hit.click();
  await page.getByTestId('spacing-ladder').waitFor();
  const relation = await page.getByTestId('ladder-relation').innerText();
  expect(/^Row gap 24 px/.test(relation), `ladder relation: ${relation}`);
  expect(await page.getByTestId('ladder-rowGap').getAttribute('aria-current') === 'true', 'the ladder does not mark the row gap');
  await page.keyboard.press('Alt+ArrowUp');
  await settled(page);
  const up = await page.getByTestId('ladder-rowGap').getAttribute('data-value');
  expect(up === '32', `Alt+Up made the row gap ${up} px`);
  await page.getByTestId('density-custom').waitFor({ timeout: 2_000 });
  await page.keyboard.press('Alt+ArrowDown');
  await settled(page);
  expect(await page.getByTestId('ladder-rowGap').getAttribute('data-value') === '24', 'Alt+Down did not step back');
  expect(await count(page, 'density-custom') === 0, 'still "Custom" at the normal preset');
  await page.getByTestId('ladder-sectionGap-up').click();
  await settled(page);
  expect(await page.getByTestId('ladder-sectionGap').getAttribute('data-value') === '88', 'the ladder button did not step the section gap');
  const result = await verifyNow(page);
  expect(/^Verified: 0 violations/.test(result), `verify: ${result}`);
  await page.getByTestId('tools').click();
  await page.getByTestId('density-normal').click();
  await settled(page);
  expect(await geometry(page) === before, 'Normal did not restore the layout');
  await page.keyboard.press('Escape');
  await rest(page);
  expect(await count(page, 'gap-chip') === 0, 'chips are left after Escape');
  return `ladder marks "${relation}"; Alt+↑/↓ and the ladder step; Custom shown; ${result.split('\n')[0]}`;
}

async function main() {
  const { results, step } = stepper();
  mkdirSync(SHOTS, { recursive: true });
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const viewport = { width: 1440, height: 1000 };
    const video = process.env.SPACING_VIDEO ? { dir: process.env.SPACING_VIDEO, size: { width: 1440, height: 1000 } } : undefined;
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, recordVideo: video });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());
    await page.goto(`${editor.url}?sample=engine&w=1315&all=1`, { waitUntil: 'load' });
    await laidOut(page, 13);
    await page.getByTestId('tab-style').click();
    await step('nothing drawn at rest', () => stepRest(page));
    await step('resting on a gap outlines it alone; selecting lights its relatives', () => stepHover(page));
    await step('a drag steps through the scale and drops as previewed', () => stepDrag(page));
    await step('a refused step names its reason and changes nothing', () => stepBlocked(page));
    await step('select, Alt+arrows, ladder and Custom', () => stepSelectAndKeys(page));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
    await context.close();
  } finally {
    await browser.close();
    editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
