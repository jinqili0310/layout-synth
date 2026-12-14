/**
 * The grid system end to end in a real browser (docs/editor/grid.md).
 *
 *   node e2e/builder-05.cjs
 *
 * What it checks:
 *   1. The Style tab's proportion cards and Tight / Normal / Roomy control change the page: the summary, the grid
 *      overlay and the measured gutters follow the design recomputed from SPEC 3.5 (e2e/design-proof/model.cjs),
 *      and the verifier still finds 0 violations.
 *   2. "Show grid" toggles the overlay; Preview and Download never contain it.
 *   3. Across widths, the overlay's columns, lanes, guides and gap bands are the design's, and every measured box
 *      edge lies on a column edge or a ratio guide. Dragging the width ruler updates the overlay live.
 *   4. Resizing a block snaps to a column edge or guide, shows it, and sets that span hint; dropping a block on
 *      the right quarter of another puts it beside, split at the snapped edge.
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

/** What the overlay draws and where the boxes are, in page pixels. */
const drawn = (page) => page.evaluate(() => {
  const data = (sel, ...keys) => [...document.querySelectorAll(`[data-testid=page] [data-testid=${sel}]`)].map((el) => Object.fromEntries(keys.map((k) => [k, el.dataset[k]])));
  const num = (list) => list.map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, /^-?\d+$/.test(v) ? Number(v) : v])));
  const overlay = document.querySelector('[data-testid=grid-overlay]');
  const boxes = [...document.querySelectorAll('[data-testid=page] .lp-box:not(.lp-placeholder)')].map((el) => {
    const x = parseFloat(el.style.left);
    return { id: el.dataset.block, x, right: x + parseFloat(el.style.width) };
  });
  return {
    width: Number(document.querySelector('[data-testid=page]').dataset.width),
    overlay: overlay ? { columns: Number(overlay.dataset.columns), gutter: Number(overlay.dataset.gutter) } : undefined,
    cols: num(data('grid-col', 'x', 'w')),
    lanes: num(data('grid-lane', 'lane', 'x0', 'x1')),
    guides: num(data('grid-guide', 'lane', 'k', 'x0', 'x1')),
    gaps: num(data('grid-gap', 'gap', 'kind')),
    boxes,
  };
});

/** Differences between what is drawn and the design at its width; empty when they agree. */
function overlayProblems(d, design) {
  const g = design.grid;
  const out = [];
  if (!d.overlay) return ['no grid overlay'];
  if (d.overlay.columns !== design.tier.columns || d.overlay.gutter !== design.tier.gutter) out.push(`overlay ${d.overlay.columns} cols / ${d.overlay.gutter} px gutter, design ${design.tier.columns} / ${design.tier.gutter}`);
  const cols = g.L.map((x, i) => `${x}+${g.R[i] - x}`).join(' ');
  if (d.cols.map((c) => `${c.x}+${c.w}`).join(' ') !== cols) out.push(`columns ${d.cols.map((c) => `${c.x}+${c.w}`).join(' ')}, design ${cols}`);
  for (const l of d.lanes) if (g.lanes[l.lane].left !== l.x0 || g.lanes[l.lane].right !== l.x1) out.push(`lane ${l.lane} ${l.x0}..${l.x1}`);
  for (const q of d.guides) {
    const want = g.guides.find((x) => x.lane === q.lane && x.k === q.k);
    if (!want || want.right !== q.x0 || want.left !== q.x1) out.push(`guide ${q.lane} k=${q.k} ${q.x0}|${q.x1}, design ${want ? `${want.right}|${want.left}` : 'none'}`);
  }
  for (const gap of d.gaps) {
    const want = gap.kind === 'section' ? design.tier.sectionGap : design.tier.rowGap;
    if (gap.gap !== want) out.push(`${gap.kind} gap ${gap.gap}, design ${want}`);
  }
  const lefts = new Set([...g.L, ...g.guides.map((x) => x.left)]);
  const rights = new Set([...g.R, ...g.guides.map((x) => x.right)]);
  for (const b of d.boxes) {
    if (!lefts.has(b.x) || !rights.has(b.right)) out.push(`box ${b.id} ${b.x}..${b.right} is off the columns and guides`);
  }
  return out;
}

async function sweep(page, key, density) {
  const lines = [];
  for (const w of WIDTHS) {
    await setWidth(page, w);
    const d = await drawn(page);
    const problems = overlayProblems(d, designAt(key, w, density));
    expect(problems.length === 0, `${key}/${density} at ${w}: ${problems.slice(0, 5).join('; ')}`);
    lines.push(`${w}: ${d.cols.length} cols, ${d.guides.length} guides, ${d.gaps.length} gaps, ${d.boxes.length} boxes`);
  }
  return lines;
}

/** Drags the width slider in steps; at every step the overlay is the design at the width just drawn. */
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
    const problems = overlayProblems(d, designAt('golden', d.width, 'normal'));
    expect(problems.length === 0, `while dragging, at ${d.width}: ${problems.slice(0, 3).join('; ')}`);
    seen.push(d.width);
  }
  await page.mouse.up();
  await settled(page);
  expect(new Set(seen).size === seen.length, `the drag did not change the width: ${seen}`);
  return seen;
}

/** Drags the right corner of `id` 30% of its width to the left and returns what the ghost snapped to. */
async function resize(page, id) {
  await selectBlock(page, id);
  const handle = await page.getByTestId('resize-corner').boundingBox();
  const box = await boxOf(page, id).boundingBox();
  const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - box.width * 0.3, y, { steps: 8 });
  const ghost = page.getByTestId('resize-ghost');
  const snap = { x: Number(await ghost.getAttribute('data-snap-x')), kind: await ghost.getAttribute('data-snap-kind'), twelfths: await ghost.getAttribute('data-twelfths'), label: (await ghost.innerText()).trim() };
  expect(await page.getByTestId('snap-line').isVisible(), 'no snap line while resizing');
  // shoot() parks the mouse, which would move the held drag; capture the ghost where it is.
  await page.screenshot({ path: join(ROOT, 'docs/layout/e2e-screenshots/builder-05/resize-snap.png'), animations: 'disabled', caret: 'hide' });
  await page.mouse.up();
  await settled(page);
  return snap;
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
    const problems = overlayProblems(await drawn(page), designAt(key, 1315, density));
    expect(problems.length === 0, `${key}/${density}: ${problems.slice(0, 3).join('; ')}`);
    await verified(page);
  }
  await style(page, 'golden', 'normal');
  await shoot(page, 'style-tab.png');
  return `gutter ${before} → roomy/tight/roomy as designed; summary "${(await summary.innerText()).replace(/\s+/g, ' ')}"`;
}

async function stepToggle(page) {
  const overlay = page.getByTestId('grid-overlay');
  expect(await overlay.count() === 1, 'the grid is not shown by default');
  await page.getByTestId('show-grid').click();
  expect(await overlay.count() === 0, 'the grid is still shown');
  await page.getByTestId('show-grid').click();
  expect(await overlay.count() === 1, 'the grid did not come back');
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('.lp-box').first().waitFor();
  expect(await frame.locator('[class*=grid-]').count() === 0, 'Preview draws the grid');
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-overlay').waitFor({ state: 'detached' });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const html = readFileSync(await download.path(), 'utf8');
  expect(!/grid-(overlay|col|lane|guide|gap)/.test(html), 'Download contains the grid');
  return `toggled off and on; Preview and Download (${(html.length / 1e3).toFixed(0)} KB) without it`;
}

async function stepResize(page) {
  await setWidth(page, 1315);
  const design = designAt('golden', 1315, 'normal');
  const snap = await resize(page, 'w2');
  const edges = snap.kind === 'guide' ? design.grid.guides.map((g) => g.right) : design.grid.R;
  expect(edges.includes(snap.x), `snapped to ${snap.x} (${snap.kind}), not a ${snap.kind} edge`);
  await panelTab(page, 'block');
  const span = await page.getByTestId('hint-span').inputValue();
  expect(span === snap.twelfths, `snapped to ${snap.twelfths} twelfths, the span hint is ${span}`);
  const problems = overlayProblems(await drawn(page), design);
  expect(problems.length === 0, problems.slice(0, 3).join('; '));
  await verified(page);
  await undo(page);
  return `"${snap.label}" at x ${snap.x} (${snap.kind}), span hint ${span}`;
}

async function stepBeside(page) {
  await setWidth(page, 1315);
  await selectBlock(page, 'w6');
  const source = await page.getByTestId('block-tab-handle').boundingBox();
  const target = await boxOf(page, 'w2').boundingBox();
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width * 0.9, target.y + target.height / 2, { steps: 10 });
  await page.mouse.move(target.x + target.width * 0.92, target.y + target.height / 2, { steps: 2 });
  const marker = page.getByTestId('drop-snap');
  expect(await marker.isVisible(), 'no snap marker on the right quarter');
  const label = (await marker.innerText()).trim();
  const snapX = Number(await marker.getAttribute('data-snap-x'));
  await page.screenshot({ path: join(ROOT, 'docs/layout/e2e-screenshots/builder-05/beside-drop.png'), animations: 'disabled', caret: 'hide' });
  await page.mouse.up();
  await settled(page);
  const [a, b] = await Promise.all(['w2', 'w6'].map((id) => boxOf(page, id).boundingBox()));
  expect(Math.round(a.y) === Math.round(b.y) && b.x > a.x, `w6 is not beside w2: ${JSON.stringify([a, b])}`);
  const d = await drawn(page);
  const left = d.boxes.find((x) => x.id === 'w2');
  expect(left && left.right === snapX, `the split was shown at ${snapX}, w2 ends at ${left && left.right}`);
  const problems = overlayProblems(d, designAt('golden', 1315, 'normal'));
  expect(problems.length === 0, problems.slice(0, 3).join('; '));
  await verified(page);
  await undo(page);
  return `"${label}" at x ${snapX}: w6 now beside w2 at y ${Math.round(a.y)}`;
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
    await page.goto(`${editor.url}/`, { waitUntil: 'load' });
    await website(page);

    await step('proportion and spacing change the summary, the overlay and the gutters as designed', () => stepStyle(page));
    await step('"Show grid" toggles the overlay; Preview and Download never draw it', () => stepToggle(page));
    for (const [key, density] of [['golden', 'normal'], ['perfect-fourth', 'tight'], ['augmented-fourth', 'roomy']]) {
      await step(`${key}/${density}: across ${WIDTHS.join(', ')} px the overlay is the design and every box is on it`, async () => {
        await style(page, key, density);
        const lines = await sweep(page, key, density);
        for (const w of [390, 820, 1440]) {
          if (key !== 'golden') break;
          await setWidth(page, w);
          await shoot(page, `overlay-${w}.png`, page.getByTestId('canvas'));
        }
        return lines.join('; ');
      });
    }
    await step('dragging the width ruler redraws the overlay at every width', async () => {
      await style(page, 'golden', 'normal');
      return `widths ${(await dragRuler(page)).join(', ')}`;
    });
    await step('resizing snaps to a column edge or guide and sets that span hint', () => stepResize(page));
    await step('dropping on the right quarter of a block puts it beside, split at the snapped edge', () => stepBeside(page));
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
