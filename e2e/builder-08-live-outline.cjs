/**
 * The live drag preview (R43; docs/editor/grid.md, "Live drag") for the two drags builder/07 left out (backlog c of
 * builder/08), at 1440 px with every shown frame checked by the verifier (?live-verify):
 *   1. A block dragged within the page outline ("On this page"): while it is held over another block's row, the
 *      canvas draws the page with the block moved there; the drop gives exactly that page; one undo restores it.
 *   2. A block dragged from the outline onto the canvas: the page with it on the legal target under the pointer is
 *      drawn live, and the drop gives that page.
 *   3. A palette block dragged onto an empty page (no menu bar, no footer): the page with the block as its first is
 *      drawn live before the drop, and the drop gives that page.
 *   4. Every frame shown verified with 0 violations; no page error and no console error.
 * Screenshots go to docs/layout/e2e-screenshots/builder-08-final/.
 */
const { join } = require('node:path');
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, panelTab, boxOf, outlineIds } = require('./editor-server.cjs');
const { checks, tally, geometry, lines, stable, fresh, undo, liveFrame } = require('./live-drag-helpers.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-08-final');
const shot = (page, name) => page.getByTestId('canvas').screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });
const row = (page, id) => page.locator(`[data-testid=outline-item][data-block-id="${id}"]`);

/** Presses on a source box and moves onto (x, y), holding the button; then nudges, as a browser sends dragovers. */
async function holdOver(page, source, x, y) {
  await source.scrollIntoViewIfNeeded();
  const from = await source.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 16 });
}

async function release(page, x, y) {
  // Playwright sends no dragover while the pointer rests, so the drop needs a fresh one, as a browser would send.
  for (const dx of [2, 4]) await page.mouse.move(x + dx, y);
  await page.mouse.up();
  await settled(page);
  return stable(page);
}

async function stepOutline(page, url) {
  await fresh(page, url, 1440);
  const before = await geometry(page);
  const order = await outlineIds(page);
  const id = 'home-night';
  await row(page, id).scrollIntoViewIfNeeded();
  const onto = await row(page, 'home-house').boundingBox();
  await holdOver(page, row(page, id), onto.x + onto.width / 2, onto.y + 3);
  const f = await liveFrame(page, /^slot:/);
  expect(f.key?.startsWith(`slot:${id}:`), `no live frame of the outline move (key ${f.key})`);
  const mid = await geometry(page);
  expect(mid !== before, 'mid-drag, the canvas still draws the page as it was');
  await shot(page, 'live-outline-held.png');
  const dropped = await release(page, onto.x + onto.width / 2, onto.y + 3);
  expect(dropped === mid, `the drop differs from the preview: ${lines(dropped, mid)} / ${lines(mid, dropped)}`);
  const now = await outlineIds(page);
  expect(now.indexOf(id) === now.indexOf('home-house') - 1, `outline order: ${now.join(' ')}`);
  await undo(page);
  expect((await outlineIds(page)).join() === order.join(), 'undo did not restore the order');
  expect((await stable(page)) === before, 'undo did not restore the layout');
  return `${id} previewed and dropped above home-house (${f.key}); undone`;
}

async function stepToCanvas(page, url) {
  await fresh(page, url, 1440);
  const before = await geometry(page);
  await boxOf(page, 'home-week').scrollIntoViewIfNeeded();
  const to = await boxOf(page, 'home-week').boundingBox();
  await holdOver(page, row(page, 'home-why'), to.x + to.width / 2, to.y + 3);
  const f = await liveFrame(page, /^move:home-why:/);
  expect(f.key?.startsWith('move:home-why:'), `no live frame of the move onto the canvas (key ${f.key})`);
  const mid = await geometry(page);
  expect(mid !== before, 'mid-drag, the canvas still draws the page as it was');
  const dropped = await release(page, to.x + to.width / 2, to.y + 3);
  expect(dropped === mid, `the drop differs from the preview: ${lines(dropped, mid)} / ${lines(mid, dropped)}`);
  return `home-why previewed and dropped on the canvas (${f.key})`;
}

async function emptyPage(page, url) {
  await fresh(page, url, 1440);
  await page.getByRole('button', { name: 'New page' }).click();
  await settled(page);
  await panelTab(page, 'style');
  await page.getByTestId('site-footer').uncheck();
  await page.getByTestId('site-top').uncheck();
  await settled(page);
  expect((await page.locator('[data-testid=page] .lp-box').count()) === 0, 'the new page is not empty');
}

async function stepEmpty(page, url) {
  await emptyPage(page, url);
  await panelTab(page, 'add');
  const stage = await page.getByTestId('canvas-stage').boundingBox();
  const [x, y] = [stage.x + stage.width / 2, stage.y + Math.min(stage.height / 2, 200)];
  await holdOver(page, page.getByTestId('add-text'), x, y);
  const f = await liveFrame(page, /^add:/);
  expect(f.key?.startsWith('add:'), `no live frame of the add (key ${f.key})`);
  const mid = await geometry(page);
  expect(mid.split('\n').filter(Boolean).length === 1, `mid-drag, the empty page shows ${mid ? mid.split('\n').length : 0} blocks, not 1`);
  expect(!(await page.getByText('This page is empty.').isVisible()), 'the empty-page note is drawn over the preview');
  await shot(page, 'live-empty-add-held.png');
  const dropped = await release(page, x, y);
  expect(dropped === mid, `the drop differs from the preview: ${lines(dropped, mid)} / ${lines(mid, dropped)}`);
  return `the first block is drawn before the drop (${f.key}) and lands there`;
}

async function run(page, url, stepOf) {
  // A failed step must not leave the button held for the next one.
  const step = (name, fn) => stepOf(name, async () => {
    try {
      return await fn();
    } finally {
      await page.mouse.up();
    }
  });
  await step('outline: a block dragged in the outline is drawn live and dropped there', () => stepOutline(page, url));
  await step('outline → canvas: drawn live on the legal target, dropped there', () => stepToCanvas(page, url));
  await step('empty page: a palette block is drawn live as the first block', () => stepEmpty(page, url));
  await step('every live frame verified with 0 violations', async () => {
    await tally(page);
    expect(checks.frames > 0 && checks.verified > 0 && checks.violations === 0, `frames ${checks.frames}, verified ${checks.verified}, violations ${checks.violations}`);
    return `${checks.frames} frames, ${checks.verified} verified, 0 violations`;
  });
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  try {
    await run(page, server.url, step);
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
      return 'clean';
    });
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-08-live-outline: all ${results.length} steps passed` : `builder-08-live-outline: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
