/**
 * The grid system end to end in a real browser (docs/editor/grid.md).
 *
 *   node e2e/builder-05.cjs
 *
 * What it checks:
 *   1. The Style tab's proportion cards and Tight / Normal / Roomy control change the page: the summary and the
 *      measured boxes follow the design recomputed from SPEC 3.5 (e2e/design-proof/model.cjs), and the verifier
 *      still finds 0 violations.
 *   2. No grid is drawn at rest: no overlay, no "Show grid" toggle, no cues; Preview and Download never draw any.
 *   3. Across widths, and while the width ruler is dragged, every measured box edge lies on a column edge or a
 *      ratio guide of the design.
 *   4. Resizing a block shows the row's columns and guides (the design's, for that lane), the snap line on a column
 *      edge or guide, a "n of 12 columns" label and, the first time, "Blocks snap to the page grid."; the drop sets
 *      that span hint and the cues are gone afterwards.
 *   5. Dragging a block by its body onto the right quarter of another shows the same row cues and a ghost that
 *      snaps to a column edge or guide; the drop puts it beside, split there, and the cues are gone.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-05/.
 */
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { startEditor, stepper, expect, settled, shoot, useShots, laidOut, verifyNow, tools, panelTab, selectBlock, boxOf } = require('./editor-server.cjs');
const { join } = require('node:path');
const { designAt } = require('./design-proof/model.cjs');

const ROOT = join(__dirname, '..');

useShots('builder-05');

const WIDTHS = [390, 820, 1023, 1315, 1920];

async function website(page) {
  await tools(page);
  await page.getByTestId('website-page').click();
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  return laidOut(page, 12);
}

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

async function style(page, key, density) {
  await panelTab(page, 'style');
  await page.getByTestId(`proportion-${key}`).click();
  await page.getByTestId(`density-${density}`).click();
  await settled(page);
  expect(await page.getByTestId(`proportion-${key}`).getAttribute('aria-checked') === 'true', `${key} is not checked`);
  expect(await page.getByTestId(`density-${density}`).getAttribute('aria-checked') === 'true', `${density} is not checked`);
}

/** Where the boxes are, in page pixels. */
const drawn = (page) => page.evaluate(() => {
  const boxes = [...document.querySelectorAll('[data-testid=page] .lp-box:not(.lp-placeholder)')].map((el) => {
    const x = parseFloat(el.style.left);
    return { id: el.dataset.block, x, right: x + parseFloat(el.style.width) };
  });
  return { width: Number(document.querySelector('[data-testid=page]').dataset.width), boxes };
});

/** What the drag cues draw, in page pixels; undefined when none are shown. */
const cues = (page) => page.evaluate(() => {
  const row = document.querySelector('[data-testid=snap-cues]');
  if (!row) return undefined;
  const all = (sel) => [...row.querySelectorAll(`[data-testid=${sel}]`)].map((el) => el.dataset);
  const line = document.querySelector('[data-testid=snap-line]');
  const ghost = document.querySelector('[data-testid=snap-ghost]');
  return {
    lane: row.dataset.lane,
    cols: all('cue-col').map((d) => ({ x: Number(d.x), w: Number(d.w) })),
    marks: all('cue-mark').map((d) => ({ x: Number(d.x), kind: d.kind })),
    snap: line ? { x: Number(line.dataset.x), kind: line.dataset.kind, twelfths: line.dataset.twelfths } : undefined,
    ghost: ghost ? { x0: Number(ghost.dataset.x0), x1: Number(ghost.dataset.x1) } : undefined,
    label: document.querySelector('[data-testid=snap-label]')?.firstChild?.textContent?.trim(),
    hint: Boolean(document.querySelector('[data-testid=snap-hint]')),
  };
});

/** Boxes whose edges are off the design's column edges and ratio guides; empty when all are on them. */
function boxProblems(d, design) {
  const g = design.grid;
  const lefts = new Set([...g.L, ...g.guides.map((x) => x.left)]);
  const rights = new Set([...g.R, ...g.guides.map((x) => x.right)]);
  return d.boxes.filter((b) => !lefts.has(b.x) || !rights.has(b.right)).map((b) => `box ${b.id} ${b.x}..${b.right} is off the columns and guides`);
}

/** Differences between the drawn cues and the design's columns and guides for the cued lane. */
function cueProblems(c, design) {
  const g = design.grid;
  if (!c) return ['no cues while dragging'];
  const lane = g.lanes[c.lane];
  const out = [];
  const want = g.L.map((x, i) => ({ x, w: g.R[i] - x })).filter((col) => col.x >= lane.left && col.x + col.w <= lane.right);
  if (c.cols.map((x) => `${x.x}+${x.w}`).join(' ') !== want.map((x) => `${x.x}+${x.w}`).join(' ')) {
    out.push(`columns ${c.cols.map((x) => `${x.x}+${x.w}`).join(' ')}, design ${want.map((x) => `${x.x}+${x.w}`).join(' ')}`);
  }
  const edges = new Set([...g.L, ...g.R, ...g.guides.flatMap((x) => [x.left, x.right])]);
  for (const m of c.marks) if (!edges.has(m.x)) out.push(`${m.kind} mark at ${m.x} is not a design edge`);
  if (!c.snap || !edges.has(c.snap.x)) out.push(`snap line at ${c.snap && c.snap.x} is not a design edge`);
  return out;
}

async function sweep(page, key, density) {
  const lines = [];
  for (const w of WIDTHS) {
    await setWidth(page, w);
    const d = await drawn(page);
    const problems = boxProblems(d, designAt(key, w, density));
    expect(problems.length === 0, `${key}/${density} at ${w}: ${problems.slice(0, 5).join('; ')}`);
    expect(await cues(page) === undefined, `cues drawn at rest at ${w}`);
    lines.push(`${w}: ${d.boxes.length} boxes on the grid`);
  }
  return lines;
}

/** Drags the width slider in steps; at every step the boxes are on the design at the width just drawn. */
async function dragRuler(page) {
  const slider = await page.getByTestId('width-slider').boundingBox();
  const y = slider.y + slider.height / 2;
  await page.mouse.move(slider.x + slider.width * 0.7, y);
  await page.mouse.down();
  const seen = [];
  for (const f of [0.6, 0.45, 0.3, 0.15]) {
    await page.mouse.move(slider.x + slider.width * f, y, { steps: 4 });
    await settled(page);
    const d = await drawn(page);
    const problems = boxProblems(d, designAt('golden', d.width, 'normal'));
    expect(problems.length === 0, `while dragging, at ${d.width}: ${problems.slice(0, 3).join('; ')}`);
    seen.push(d.width);
  }
  await page.mouse.up();
  await settled(page);
  expect(new Set(seen).size === seen.length, `the drag did not change the width: ${seen}`);
  return seen;
}

/** Saves a screenshot of the canvas while a drag is held (shoot() would park the mouse and move the drag). */
async function held(page, name) {
  await page.getByTestId('canvas').screenshot({ path: join(ROOT, 'docs/layout/e2e-screenshots/builder-05', name), animations: 'disabled', caret: 'hide' });
}

/** After a drop the cues settle and then disappear. */
async function cuesGone(page) {
  await page.waitForFunction(() => !document.querySelector('[data-testid=snap-cues], [data-testid=snap-line], [data-testid=snap-ghost], [data-testid=snap-label]'), null, { timeout: 5_000 });
}

/** Drags the right corner of `id` 30% of its width to the left and returns what the cues showed. */
async function resize(page, id) {
  await selectBlock(page, id);
  const handle = await page.getByTestId('resize-corner').boundingBox();
  const box = await boxOf(page, id).boundingBox();
  const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - box.width * 0.3, y, { steps: 8 });
  const c = await cues(page);
  await held(page, 'resize-snap.png');
  await page.mouse.up();
  await settled(page);
  await cuesGone(page);
  return c;
}

/** Undo is ignored while a field has focus. */
async function undo(page) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
}

async function stepStyle(page) {
  await setWidth(page, 1315);
  await style(page, 'golden', 'normal');
  const summary = page.getByTestId('grid-summary');
  const before = await summary.getAttribute('data-gutter');
  for (const [key, density] of [['golden', 'roomy'], ['perfect-fifth', 'tight'], ['minor-third', 'roomy']]) {
    await style(page, key, density);
    const t = designAt(key, 1315, density).tier;
    const got = ['data-columns', 'data-gutter', 'data-row-gap', 'data-section-gap'].map(async (a) => Number(await summary.getAttribute(a)));
    const values = await Promise.all(got);
    expect(values.join('/') === [t.columns, t.gutter, t.rowGap, t.sectionGap].join('/'), `${key}/${density}: summary ${values.join('/')}, design ${t.columns}/${t.gutter}/${t.rowGap}/${t.sectionGap}`);
    const problems = boxProblems(await drawn(page), designAt(key, 1315, density));
    expect(problems.length === 0, `${key}/${density}: ${problems.slice(0, 3).join('; ')}`);
    await verified(page);
  }
  await style(page, 'golden', 'normal');
  await shoot(page, 'style-tab.png');
  return `gutter ${before} → roomy/tight/roomy as designed; summary "${(await summary.innerText()).replace(/\s+/g, ' ')}"`;
}

async function stepAtRest(page) {
  expect(await page.getByTestId('show-grid').count() === 0, 'a "Show grid" toggle is still there');
  expect(await page.locator('[data-testid=grid-overlay], [class*=grid-overlay]').count() === 0, 'a grid overlay is drawn');
  expect(await cues(page) === undefined, 'drag cues are drawn at rest');
  await selectBlock(page, 'w2');
  expect(await cues(page) === undefined, 'drag cues are drawn for a selected block');
  await shoot(page, 'canvas-at-rest.png', page.getByTestId('canvas'));
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('.lp-box').first().waitFor();
  expect(await frame.locator('[class*=grid-], [class*=cue-], [class*=snap-]').count() === 0, 'Preview draws grid cues');
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-overlay').waitFor({ state: 'detached' });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const html = readFileSync(await download.path(), 'utf8');
  expect(!/grid-(overlay|col|lane|guide|gap)|cue-(row|col|mark)|snap-(line|ghost|label)/.test(html), 'Download contains grid cues');
  return `no overlay, toggle or cues; Preview and Download (${(html.length / 1e3).toFixed(0)} KB) without them`;
}

async function stepResize(page) {
  await setWidth(page, 1315);
  const design = designAt('golden', 1315, 'normal');
  const c = await resize(page, 'w2');
  const problems = cueProblems(c, design);
  expect(problems.length === 0, problems.slice(0, 3).join('; '));
  const edges = c.snap.kind === 'guide' ? design.grid.guides.map((g) => g.right) : design.grid.R;
  expect(edges.includes(c.snap.x), `snapped to ${c.snap.x} (${c.snap.kind}), not a ${c.snap.kind} edge`);
  expect(/^\d+ of 12 columns$|\d+ \/ \d+$/.test(c.label ?? ''), `label "${c.label}"`);
  expect(c.hint, 'no "Blocks snap to the page grid." hint on the first drag');
  await panelTab(page, 'block');
  const span = await page.getByTestId('hint-span').inputValue();
  expect(span === c.snap.twelfths, `snapped to ${c.snap.twelfths} twelfths, the span hint is ${span}`);
  expect(boxProblems(await drawn(page), design).length === 0, 'a box is off the grid after the resize');
  await verified(page);
  await undo(page);
  return `"${c.label}" at x ${c.snap.x} (${c.snap.kind}), ${c.cols.length} columns and ${c.marks.length} snap marks in lane ${c.lane}, span hint ${span}`;
}

async function stepBeside(page) {
  await setWidth(page, 1315);
  const design = designAt('golden', 1315, 'normal');
  const source = await boxOf(page, 'w6').boundingBox();
  const target = await boxOf(page, 'w2').boundingBox();
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width * 0.9, target.y + target.height / 2, { steps: 10 });
  await page.mouse.move(target.x + target.width * 0.92, target.y + target.height / 2, { steps: 2 });
  const layer = page.getByTestId('move-layer');
  expect(await layer.getAttribute('data-verdict') === 'beside', `verdict ${await layer.getAttribute('data-verdict')}: ${await layer.getAttribute('data-reason')}`);
  const c = await cues(page);
  const problems = cueProblems(c, design);
  expect(problems.length === 0, problems.slice(0, 3).join('; '));
  expect(c.ghost && design.grid.R.concat(design.grid.guides.map((g) => g.right)).includes(c.ghost.x1), `ghost ${JSON.stringify(c.ghost)} does not end on a column or guide`);
  await held(page, 'beside-drop.png');
  await page.mouse.up();
  await settled(page);
  await cuesGone(page);
  const [a, b] = await Promise.all(['w2', 'w6'].map((id) => boxOf(page, id).boundingBox()));
  expect(Math.round(a.y) === Math.round(b.y) && b.x > a.x, `w6 is not beside w2: ${JSON.stringify([a, b])}`);
  const d = await drawn(page);
  const left = d.boxes.find((x) => x.id === 'w2');
  expect(left && left.right === c.snap.x, `the split was shown at ${c.snap.x}, w2 ends at ${left && left.right}`);
  expect(boxProblems(d, design).length === 0, 'a box is off the grid after the drop');
  await verified(page);
  await undo(page);
  return `"${c.label}" at x ${c.snap.x}: w6 now beside w2 at y ${Math.round(a.y)}; cues gone after the drop`;
}

async function main() {
  console.log('Builder 05: grid, proportion, spacing, snapping');
  const editor = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await page.goto(`${editor.url}/?sample=engine`, { waitUntil: 'load' });
    await website(page);

    await step('proportion and spacing change the summary and the boxes as designed', () => stepStyle(page));
    await step('no grid at rest: no overlay, no toggle, no cues; Preview and Download never draw them', () => stepAtRest(page));
    for (const [key, density] of [['golden', 'normal'], ['perfect-fourth', 'tight'], ['augmented-fourth', 'roomy']]) {
      await step(`${key}/${density}: across ${WIDTHS.join(', ')} px every box is on the design's columns and guides`, async () => {
        await style(page, key, density);
        return (await sweep(page, key, density)).join('; ');
      });
    }
    await step('dragging the width ruler keeps every box on the grid at every width', async () => {
      await style(page, 'golden', 'normal');
      return `widths ${(await dragRuler(page)).join(', ')}`;
    });
    await step('resizing shows the row grid, snaps to a column edge or guide, sets that span hint, then the cues go', () => stepResize(page));
    await step('dragging a block by its body to the right quarter of another puts it beside, split at the snapped edge', () => stepBeside(page));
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
