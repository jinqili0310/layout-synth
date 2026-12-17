/**
 * Builder stage 1, end to end in a real browser: the three-pane builder shell around the solver.
 *
 *   node e2e/builder-01.cjs
 *
 * What it checks:
 *   1. The page list and outline, the canvas and the block palette are all on screen.
 *   2. The downloaded page carries the solver's own layout (re-solved here with the layout package), and the
 *      ruler's ticks are its layout/2 breakpoints: every tier start, and only frame or row-instance starts.
 *   3. The downloaded file, opened at several window widths, places every box the canvas draws where the canvas
 *      does (the canvas draws only the boxes near the visible part).
 *   4. Device toggles set their widths; zoom in, out and reset change only the scale.
 *   5. The blue tab moves, duplicates and deletes the selected block; undo and redo (buttons and keys) step back.
 *   6. "+" on an edge moves the blue insertion line and the "Next block" hint; a palette click adds there.
 *   7. A palette item dragged onto the page and an outline entry dragged in the outline land where dropped.
 *   8. Text typed on the canvas reaches the outline; Search blocks + Enter adds the first match; "/" in an
 *      empty block removes it and opens the palette with the search box focused.
 *   9. Hiding the side panels widens the fitted page; Preview shows the page alone and Escape leaves it.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-01/.
 */
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, laidOut, panelTab, outlineIds, selectBlock, boxOf } = require('./editor-server.cjs');
const { tsx, scratch } = require('./layout/harness.cjs');

useShots('builder-01');

/** JSON with sorted keys, so two layouts compare by value. */
const canonical = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

function breakpoints(layout) {
  const tiers = layout.frames.slice(1).map((f) => f.from);
  const rows = layout.rows.map((r) => r.from).filter((w) => w > layout.frames[0].from && !tiers.includes(w));
  return { tiers, all: new Set([...tiers, ...rows]) };
}

/** Each drawn box as `id:left,top,width,height` in page pixels, sorted. */
const boxesIn = (root) => root.locator('.lp-box').evaluateAll((els) => els.map((el) => `${el.dataset.block}:${['left', 'top', 'width', 'height'].map((k) => Math.round(parseFloat(el.style[k]) * 10) / 10).join(',')}`).sort());

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
  expect((await page.getByTestId('page').getAttribute('data-width')) === String(w), `canvas width is not ${w}`);
}

async function download(page, dir) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const path = join(dir, file.suggestedFilename());
  await file.saveAs(path);
  return path;
}

const labels = (page) => page.getByTestId('outline-item').allInnerTexts();

async function main() {
  console.log('Builder stage 1: the builder shell');
  const editor = await startEditor();
  const browser = await chromium.launch();
  const errors = [];
  const { results, step } = stepper();
  const dir = scratch('builder-01');
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());
    let file = '';

    await step('page list, outline, canvas and palette are on screen', async () => {
      await page.goto(`${editor.url}/?sample=engine&w=1315`, { waitUntil: 'load' });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await laidOut(page, 13);
      for (const id of ['sidebar', 'outline', 'canvas', 'add-tab', 'ruler-ticks', 'status']) expect(await page.getByTestId(id).isVisible(), `${id} hidden`);
      const groups = await page.locator('.palette-group').count();
      await shoot(page, 'builder-shell.png');
      return `${(await outlineIds(page)).length} blocks in the outline, ${groups} palette groups`;
    });

    await step('the ruler ticks are the layout/2 breakpoints of the solver\'s layout', async () => {
      file = await download(page, dir);
      const data = JSON.parse(readFileSync(file, 'utf8').match(/<script type="application\/json" id="page-data">(.*?)<\/script>/s)[1]);
      writeFileSync(join(dir, 'page.json'), JSON.stringify({ heuristic: data.heuristic, blocks: data.blocks }));
      const run = tsx('e2e/builder/solve-page.ts', [join(dir, 'page.json')]);
      expect(run.code === 0, run.err);
      expect(canonical(JSON.parse(run.out)) === canonical(data.layout), 'the downloaded layout is not the solver\'s');
      const { tiers, all } = breakpoints(data.layout);
      const ticks = (await page.getByTestId('ruler-ticks').locator('.tick').evaluateAll((els) => els.map((el) => Number(el.dataset.width))));
      const stray = ticks.filter((w) => !all.has(w));
      expect(stray.length === 0, `ticks that are not breakpoints: ${stray.join(', ')}`);
      expect(tiers.every((w) => ticks.includes(w)), `tier starts ${tiers.join(', ')} not all ticked`);
      const columns = async (w) => { await setWidth(page, w); return (await page.getByTestId('status').innerText()).match(/(\d+) columns/)[1]; };
      for (const w of tiers) expect((await columns(w - 1)) !== (await columns(w)), `nothing changes at the tier tick ${w}`);
      return `${ticks.length} ticks for ${all.size} breakpoints; tiers at ${tiers.join(', ')}`;
    });

    await step('the downloaded page places every box where the canvas does', async () => {
      const viewer = await context.newPage();
      const out = [];
      for (const w of [360, 800, 1315, 1920]) {
        await viewer.setViewportSize({ width: w, height: 900 });
        await viewer.goto(`file://${file}`, { waitUntil: 'load' });
        const used = Number(await viewer.locator('#page').getAttribute('data-width'));
        await setWidth(page, used);
        const [mine, theirs] = [await boxesIn(page.getByTestId('page')), await boxesIn(viewer.locator('#page'))];
        const off = mine.filter((b) => !theirs.includes(b));
        expect(mine.length > 0 && off.length === 0 && theirs.length === 13, `${used} px: ${off.length} of the ${mine.length} drawn boxes are elsewhere in the download (${off[0]})`);
        if (w === 800) await viewer.screenshot({ path: join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-01', 'download-800.png'), fullPage: true });
        out.push(`${used} px: ${mine.length} drawn boxes match`);
      }
      await viewer.close();
      return out.join('; ');
    });

    await step('device toggles set widths; zoom changes only the scale', async () => {
      const widths = [];
      for (const d of ['phone', 'tablet', 'desktop']) {
        await page.getByTestId(`device-${d}`).click();
        await settled(page);
        expect((await page.getByTestId(`device-${d}`).getAttribute('aria-pressed')) === 'true', `${d} not pressed`);
        widths.push(Number(await page.getByTestId('page').getAttribute('data-width')));
      }
      expect(widths[0] < widths[1] && widths[1] < widths[2], `device widths ${widths.join(', ')}`);
      const scale = async () => Number(await page.getByTestId('page').getAttribute('data-scale'));
      const s0 = await scale();
      await page.getByTestId('zoom-in').click();
      const s1 = await scale();
      await page.getByTestId('zoom-out').click();
      await page.getByTestId('zoom-out').click();
      const s2 = await scale();
      await page.getByTestId('zoom').click();
      const s3 = await scale();
      expect(s1 > s0 && s2 < s0 && Math.abs(s3 - s0) < 1e-9, `scales ${s0} ${s1} ${s2} ${s3}`);
      expect((await page.getByTestId('page').getAttribute('data-width')) === String(widths[2]), 'zoom changed the width');
      return `devices ${widths.join(' / ')} px; scale ${s0.toFixed(3)} → ${s1.toFixed(3)} → ${s2.toFixed(3)} → ${s3.toFixed(3)}`;
    });

    await step('the blue tab moves, duplicates and deletes; undo and redo step back', async () => {
      await page.getByRole('button', { name: 'New page' }).click();
      for (const [kind, text] of [['h1', 'Alpha'], ['text', 'Bravo paragraph.'], ['text', 'Charlie paragraph.']]) {
        await page.getByTestId(`add-${kind}`).click();
        await page.getByTestId('inline-editor').fill(text);
        await page.keyboard.press('Escape');
      }
      await laidOut(page, 3);
      const ids = await outlineIds(page);
      const chrome = page.getByTestId('selection');
      await selectBlock(page, ids[1]);
      await chrome.getByRole('button', { name: 'Move block down' }).click();
      expect(canonical(await outlineIds(page)) === canonical([ids[0], ids[2], ids[1]]), 'move down');
      await chrome.getByRole('button', { name: 'Move block up' }).click();
      expect(canonical(await outlineIds(page)) === canonical(ids), 'move up');
      await chrome.getByRole('button', { name: 'Duplicate block' }).click();
      expect((await labels(page)).filter((l) => l.includes('Bravo')).length === 2, 'duplicate');
      await shoot(page, 'builder-selected.png');
      await chrome.getByRole('button', { name: 'Delete' }).click();
      expect(canonical(await outlineIds(page)) === canonical(ids), 'delete');
      await page.getByTestId('undo').click();
      expect((await outlineIds(page)).length === 4, 'undo button');
      await page.getByTestId('redo').click();
      expect((await outlineIds(page)).length === 3, 'redo button');
      await page.locator('body').click({ position: { x: 5, y: 900 } });
      await page.keyboard.press('ControlOrMeta+z');
      expect((await outlineIds(page)).length === 4, 'undo key');
      await page.keyboard.press('ControlOrMeta+Shift+z');
      expect((await outlineIds(page)).length === 3, 'redo key');
      await laidOut(page, 3);
    });

    await step('"+" on an edge moves the insertion line and the hint; a palette click adds there', async () => {
      const ids = await outlineIds(page);
      await selectBlock(page, ids[1]);
      await page.getByTestId('plus-bottom').click();
      await page.getByTestId('insert-line').waitFor();
      const under = await page.getByTestId('next-hint').innerText();
      expect(under.includes('under') && under.includes('Bravo'), under);
      await shoot(page, 'builder-plus-hint.png');
      await page.getByTestId('add-h2').click();
      await page.getByTestId('inline-editor').fill('Delta');
      await page.keyboard.press('Escape');
      expect((await labels(page))[2].includes('Delta'), `order ${(await labels(page)).join(' | ')}`);
      await selectBlock(page, ids[0]);
      await page.getByTestId('plus-left').click();
      const above = await page.getByTestId('next-hint').innerText();
      expect(above.includes('above') && above.includes('Alpha'), above);
      await page.getByTestId('add-h3').click();
      await page.getByTestId('inline-editor').fill('Echo');
      await page.keyboard.press('Escape');
      expect((await labels(page))[0].includes('Echo'), `order ${(await labels(page)).join(' | ')}`);
      await laidOut(page, 5);
      return `${under.replace(/\s+/g, ' ')}; ${above.replace(/\s+/g, ' ')}`;
    });

    await step('palette and outline drags land where dropped', async () => {
      const stage = page.getByTestId('canvas-stage');
      const at = await stage.boundingBox();
      const target = await boxOf(page, (await outlineIds(page))[0]).boundingBox();
      await page.getByTestId('add-text').dragTo(stage, { targetPosition: { x: target.x - at.x + 10, y: target.y - at.y + 2 } });
      const after = await labels(page);
      expect(after.length === 6 && after[0] === 'Text' && after[1].includes('Echo'), `palette drop: ${after.join(' | ')}`);
      await page.keyboard.press('Escape');
      const items = page.getByTestId('outline-item');
      const moved = await items.nth(1).getAttribute('data-block-id');
      const box = await items.nth(4).boundingBox();
      await items.nth(1).dragTo(items.nth(4), { targetPosition: { x: 20, y: box.height - 2 } });
      const ids = await outlineIds(page);
      expect(ids.indexOf(moved) === 4, `outline drop put the block at ${ids.indexOf(moved)}`);
      await settled(page);
      return `palette drop at 0, outline drop at ${ids.indexOf(moved)}`;
    });

    await step('typing, Search blocks + Enter, and "/" in an empty block', async () => {
      const id = (await outlineIds(page))[0];
      await selectBlock(page, id);
      await boxOf(page, id).click();
      await page.getByTestId('inline-editor').fill('Typed on the canvas');
      await page.keyboard.press('Escape');
      expect((await labels(page))[0].includes('Typed on the canvas'), 'outline label not updated');
      await panelTab(page, 'add');
      const n = (await outlineIds(page)).length;
      await page.getByLabel('Search blocks').fill('small');
      await page.getByLabel('Search blocks').press('Enter');
      expect((await outlineIds(page)).length === n + 1, 'search + Enter did not add');
      expect((await page.getByTestId('inline-editor').getAttribute('aria-label')) === 'Heading 3 text', 'not a small heading');
      await page.keyboard.press('/');
      expect((await outlineIds(page)).length === n, '"/" did not remove the empty block');
      const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
      expect(focused === 'Search blocks', `focus on ${focused}`);
      await page.keyboard.press('Escape');
      await laidOut(page, n);
    });

    await step('hiding the side panels widens the fitted page; Preview shows the page alone', async () => {
      const fit = page.getByTestId('fit');
      if ((await fit.getAttribute('aria-pressed')) !== 'true') await fit.click();
      await settled(page);
      const width = async () => Number(await page.getByTestId('page').getAttribute('data-width'));
      const w0 = await width();
      await page.getByTestId('toggle-left').click();
      await page.getByTestId('toggle-right').click();
      await settled(page);
      const w1 = await width();
      expect(!(await page.getByTestId('sidebar').isVisible()) && w1 > w0 + 400, `fitted ${w0} → ${w1} px`);
      await page.getByTestId('toggle-left').click();
      await page.getByTestId('toggle-right').click();
      await settled(page);
      expect((await width()) === w0, 'panels did not come back');
      const count = await page.getByTestId('page').locator('.lp-box:not(.lp-placeholder)').count();
      await page.getByTestId('preview').click();
      const frame = page.frameLocator('[data-testid=preview-frame]');
      await frame.locator('.lp-box').first().waitFor();
      const shown = await frame.locator('.lp-box').count();
      expect(shown === count, `preview shows ${shown} of ${count} boxes`);
      await shoot(page, 'builder-preview.png');
      await page.keyboard.press('Escape');
      await page.getByTestId('preview-overlay').waitFor({ state: 'detached' });
      return `fitted ${w0} → ${w1} px; preview ${shown} boxes`;
    });

    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `${failed} of ${results.length} steps failed.` : `All ${results.length} steps passed.`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
