/**
 * Builder stage 2, end to end in a real browser: the composite blocks of SPEC 2.5 (lists, quote, Q&A, divider,
 * buttons, menu bar, card, big number, price, chart, rating, step-by-step form, form, footer, moving banner).
 *
 *   node e2e/builder-02.cjs
 *
 * What it checks:
 *   1. The website sample lays out every block and the verifier finds 0 violations at every width.
 *   2. Every palette item, clicked in turn on an empty page, adds a block; every composite is laid out at once
 *      (only the new text, heading and image blocks wait to be filled in), and its text fits (as in 4).
 *   3. The chart's numbers, edited in the Block tab, change its bars and their hover text; "+ Bar" adds a bar.
 *   4. At several widths every text line and chip label of a composite fits its mark, and every mark lies inside
 *      its block's box (the browser's own text widths, not the model's).
 *   5. The downloaded file draws the same boxes and the same marks as the canvas.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-02/.
 */
const { join } = require('node:path');
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, laidOut, verifyNow, tools, panelTab, outlineIds, selectBlock } = require('./editor-server.cjs');
const { scratch } = require('./layout/harness.cjs');

useShots('builder-02');
const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-02');

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
  expect((await page.getByTestId('page').getAttribute('data-width')) === String(w), `canvas width is not ${w}`);
}

/** Each composite box as `id:marks` with every mark's class and position, sorted; the same on canvas and in a download. */
const marksIn = (root) => root.locator('.lp-composite').evaluateAll((els) => els.map((el) => `${el.dataset.block}:${[...el.querySelectorAll(':scope > .lc')]
  .map((m) => `${m.className}@${['left', 'top', 'width', 'height'].map((k) => Math.round(parseFloat(m.style[k]) * 10) / 10).join(',')}=${m.textContent}`).join('|')}`).sort());

/** Text lines and chip labels wider than their mark, and marks outside their box, in screen pixels. */
const misfits = (page) => page.locator('[data-testid=page] .lp-composite').evaluateAll((els) => {
  const out = [];
  for (const box of els) {
    const b = box.getBoundingClientRect();
    for (const mark of box.querySelectorAll(':scope > .lc')) {
      const r = mark.getBoundingClientRect();
      if (r.left < b.left - 0.5 || r.right > b.right + 0.5 || r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5) out.push(`${box.dataset.block} ${mark.className} outside its box`);
      if (!/lc-line|lc-chip/.test(mark.className) || !mark.textContent) continue;
      const range = document.createRange();
      range.selectNodeContents(mark);
      const text = range.getBoundingClientRect().width;
      const room = r.width - (parseFloat(getComputedStyle(mark).paddingLeft) * r.width) / mark.offsetWidth;
      if (text > room + 0.5) out.push(`${box.dataset.block} "${mark.textContent}" is ${text.toFixed(1)} px in ${room.toFixed(1)} px`);
    }
  }
  return { count: els.length, out };
});

async function download(page, dir) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const path = join(dir, file.suggestedFilename());
  await file.saveAs(path);
  return path;
}

async function website(page) {
  await tools(page);
  await page.getByTestId('website-page').click();
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  return laidOut(page, 12);
}

async function main() {
  console.log('Builder stage 2: composite blocks');
  const editor = await startEditor();
  const browser = await chromium.launch();
  const errors = [];
  const { results, step } = stepper();
  const dir = scratch('builder-02');
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());

    await step('the website sample lays out every block; the verifier finds no violation', async () => {
      await page.goto(`${editor.url}/?sample=engine&w=1315`, { waitUntil: 'load' });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await laidOut(page, 13);
      await website(page);
      const kinds = await page.locator('[data-testid=page] .lp-composite').evaluateAll((els) => [...new Set(els.map((el) => el.dataset.kind))]);
      await shoot(page, 'website-1315.png');
      const result = await verifyNow(page);
      expect(/^Verified: 0 violations/.test(result), result);
      await page.keyboard.press('Escape');
      return `${kinds.length} composite kinds drawn (${kinds.join(', ')}); ${result.split('\n')[0]}`;
    });

    await step('every palette item adds a block that is laid out', async () => {
      await page.getByRole('button', { name: 'New page' }).click();
      await settled(page);
      await panelTab(page, 'add');
      const items = await page.locator('[data-testid^=add-]:not([data-testid=add-tab])').evaluateAll((els) => els.map((el) => el.dataset.testid));
      for (const item of items) {
        await panelTab(page, 'add');
        await page.getByTestId(item).click();
        await settled(page);
      }
      const ids = await outlineIds(page);
      expect(ids.length === items.length, `${ids.length} blocks for ${items.length} palette items`);
      const status = await page.getByTestId('status').innerText();
      const placeholders = await page.locator('[data-testid=page] .lp-placeholder').evaluateAll((els) => els.map((el) => el.dataset.kind));
      // A new text, heading or image block is empty until filled in; every composite starts out filled.
      expect(placeholders.every((k) => k === 'text' || k === 'heading' || k === 'image'), `left out: ${placeholders.join(', ')}`);
      const fits = [];
      for (const w of [320, 1920]) {
        await setWidth(page, w);
        const { count, out: bad } = await misfits(page);
        expect(bad.length === 0, `${w} px: ${bad.slice(0, 3).join('; ')}`);
        fits.push(`${count} composites fit at ${w} px`);
      }
      await page.getByTestId('device-tablet').click();
      await settled(page);
      await shoot(page, 'palette-every-kind.png');
      return `${items.length} palette items; ${status.split(' · ').slice(-2, -1)[0]}; empty stand-ins: ${placeholders.join(', ')}; ${fits.join(', ')}`;
    });

    await step('chart numbers edited in the Block tab change the bars', async () => {
      await website(page);
      await setWidth(page, 1315);
      await selectBlock(page, 'w4');
      await panelTab(page, 'block');
      const bars = () => page.locator('[data-testid=page] .lp-box[data-block=w4] .lc-bar');
      const before = await bars().count();
      await page.getByLabel('Bar 1 value').fill('900');
      await settled(page);
      const tip = await bars().first().getAttribute('title');
      const tallest = await bars().evaluateAll((els) => els.reduce((a, el, i) => (el.offsetHeight > els[a].offsetHeight ? i : a), 0));
      await page.getByRole('button', { name: '+ Bar' }).click();
      await page.getByLabel('Bar 8 label').fill('Next');
      await page.getByLabel('Bar 8 value').fill('450');
      await settled(page);
      const after = await bars().count();
      expect(tip === 'Mon: 900' && tallest === 0, `first bar: "${tip}", tallest bar ${tallest}`);
      expect(after === before + 1, `${before} bars → ${after}`);
      await shoot(page, 'chart-edited.png');
      return `${before} → ${after} bars; first bar "${tip}" is the tallest`;
    });

    await step('composite text fits its marks and every mark lies in its box', async () => {
      const out = [];
      for (const w of [320, 375, 800, 1315, 1920]) {
        await setWidth(page, w);
        const { count, out: bad } = await misfits(page);
        expect(count > 0 && bad.length === 0, `${w} px: ${bad.slice(0, 3).join('; ')}`);
        out.push(`${w} px: ${count} boxes`);
      }
      await setWidth(page, 375);
      await shoot(page, 'website-375.png');
      return out.join(', ');
    });

    await step('the downloaded page draws the same marks as the canvas', async () => {
      const file = await download(page, dir);
      const viewer = await context.newPage();
      const out = [];
      for (const w of [375, 800, 1315]) {
        await viewer.setViewportSize({ width: w, height: 900 });
        await viewer.goto(`file://${file}`, { waitUntil: 'load' });
        const used = Number(await viewer.locator('#page').getAttribute('data-width'));
        await setWidth(page, used);
        const [mine, theirs] = [await marksIn(page.getByTestId('page')), await marksIn(viewer.locator('#page'))];
        const off = mine.filter((m) => !theirs.includes(m));
        expect(mine.length > 0 && off.length === 0, `${used} px: ${off.length} of ${mine.length} composite boxes differ (${(off[0] ?? '').slice(0, 120)})`);
        if (w === 800) await viewer.screenshot({ path: join(SHOTS, 'download-800.png'), fullPage: true, animations: 'disabled' });
        out.push(`${used} px: ${mine.length} composite boxes match`);
      }
      await viewer.close();
      return out.join('; ');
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
