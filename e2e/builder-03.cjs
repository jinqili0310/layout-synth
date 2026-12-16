/**
 * Builder stage 3, end to end in a real browser: layout hints, "Try another layout", section colours and
 * "First steps" (SPEC 2.6, COST 1.3).
 *
 *   node e2e/builder-03.cjs
 *
 * What it checks:
 *   1. "+" on the right edge of a block shows a blue line beside it, the Add tab says "beside", and the block it
 *      adds sits in the same row as that block on a wide page (the solver's beside hint, not a fixed position).
 *   2. Dragging the side of a block shows its width in twelfths and sets the block's preferred width.
 *   3. "Try another layout" changes the layout, the same way every time, and the verifier still finds 0 violations.
 *   4. A section colour paints a band behind the section, on the canvas and in the downloaded page.
 *   5. "First steps" ticks each step as it is done, can be closed, and stays closed after a reload.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-03/.
 */
const { join } = require('node:path');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, laidOut, verifyNow, tools, panelTab, selectBlock, boxOf } = require('./editor-server.cjs');
const { scratch } = require('./layout/harness.cjs');
const { pickFirstOther } = require('./variants-picker.cjs');

useShots('builder-03');

/** Every drawn box as `id@x,y,w`, in page order: changes when the layout does. */
const signature = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els
  .map((el) => `${el.dataset.block}@${['left', 'top', 'width'].map((k) => Math.round(parseFloat(el.style[k]))).join(',')}`).join(' '));

const topOf = async (page, id) => Math.round((await boxOf(page, id).boundingBox()).y);

async function website(page) {
  await tools(page);
  await page.getByTestId('website-page').click();
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  return laidOut(page, 12);
}

const stepDone = async (page, id) => (await page.getByTestId(`first-step-${id}`).getAttribute('data-done')) === '1';

async function main() {
  console.log('Builder stage 3: hints, another layout, section colours, first steps');
  const editor = await startEditor();
  const browser = await chromium.launch();
  const errors = [];
  const { results, step } = stepper();
  const dir = scratch('builder-03');
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());

    await step('"+" on the right edge adds a block beside the selected one', async () => {
      await page.goto(`${editor.url}/?sample=engine&w=1315`, { waitUntil: 'load' });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await laidOut(page, 13);
      expect(await page.getByTestId('first-steps-count').innerText() === '0 of 6', 'first steps do not start at 0 of 6');
      await website(page);
      await selectBlock(page, 'w6');
      await page.getByTestId('plus-right').click();
      const line = page.getByTestId('insert-line');
      expect((await line.getAttribute('data-where')) === 'beside', 'the insert line is not beside the block');
      const hint = await page.getByTestId('add-tab').innerText();
      expect(/beside/.test(hint), `Add tab hint: ${hint.slice(0, 80)}`);
      await shoot(page, 'plus-beside.png');
      await page.getByTestId('add-quote').click();
      await laidOut(page, 13);
      const added = await page.locator('[data-testid=outline-item].on').getAttribute('data-block-id');
      await panelTab(page, 'block');
      expect(await page.getByTestId('hint-beside').isChecked(), 'the new quote has no beside hint');
      const [a, b] = [await topOf(page, 'w6'), await topOf(page, added)];
      expect(a === b, `the quote is at y ${b}, the big number at y ${a}`);
      expect(await stepDone(page, 'add') && await stepDone(page, 'beside'), 'add and beside are not ticked');
      return `quote ${added} added beside w6, both at y ${a}`;
    });

    await step('dragging the side of a block sets its preferred width', async () => {
      await selectBlock(page, 'w2');
      await panelTab(page, 'block');
      const handle = await page.getByTestId('resize-corner').boundingBox();
      const box = await boxOf(page, 'w2').boundingBox();
      const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - box.width * 0.4, y, { steps: 8 });
      await shoot(page, 'resize-drag.png');
      const ghost = (await page.getByTestId('snap-label').innerText()).split('\n')[0].trim();
      const twelfths = await page.getByTestId('snap-line').getAttribute('data-twelfths');
      expect(/^\d+ of \d+ columns$|\d+ \/ \d+$/.test(ghost), `resize label: ${ghost}`);
      await page.mouse.up();
      await settled(page);
      const span = await page.getByTestId('hint-span').inputValue();
      expect(twelfths === span, `the ghost snapped to ${twelfths} twelfths ("${ghost}"), the preferred width is "${span}"`);
      expect(await stepDone(page, 'resize'), 'resize is not ticked');
      return `ghost "${ghost}", preferred width ${span} of 12`;
    });

    await step('"Try another layout" changes the layout deterministically; 0 violations', async () => {
      await page.keyboard.press('Escape');
      await selectBlock(page, 'w2');
      const before = await signature(page);
      await pickFirstOther(page);
      const first = await signature(page);
      expect(first !== before, 'the layout did not change');
      await shoot(page, 'another-layout.png');
      const result = await verifyNow(page);
      expect(/^Verified: 0 violations/.test(result), result);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Undo' }).click();
      await settled(page);
      expect(await signature(page) === before, 'undo did not bring the layout back');
      await selectBlock(page, 'w2');
      await pickFirstOther(page);
      const again = await signature(page);
      const diff = again.split(' ').filter((box) => !first.split(' ').includes(box));
      expect(again === first, `trying again gave a different layout: ${diff.join(' ')}`);
      expect(await stepDone(page, 'another'), 'another is not ticked');
      return `${result.split('\n')[0]}; the same layout again after undo`;
    });

    await step('a section colour paints a band, on the canvas and in the download', async () => {
      await selectBlock(page, 'w0');
      await page.getByTestId('swatch-inverse').click();
      await settled(page);
      const band = page.locator('[data-testid=band][data-tone=inverse]');
      expect(await band.count() === 1, `${await band.count()} inverse bands`);
      const colour = await boxOf(page, 'w0').evaluate((el) => getComputedStyle(el).color);
      expect(colour !== 'rgb(17, 17, 17)', `text in the inverse section is ${colour}`);
      await selectBlock(page, 'w1');
      await page.getByTestId('swatch-accent').click();
      await settled(page);
      await selectBlock(page, 'w7');
      await shoot(page, 'section-colours.png');
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
      const path = join(dir, file.suggestedFilename());
      await file.saveAs(path);
      const viewer = await context.newPage();
      await viewer.setViewportSize({ width: 1315, height: 900 });
      await viewer.goto(`file://${path}`, { waitUntil: 'load' });
      const tones = await viewer.locator('.lp-band').evaluateAll((els) => els.map((el) => el.className).join(' '));
      expect(/lp-tone-inverse/.test(tones) && /lp-tone-accent/.test(tones), `download bands: ${tones}`);
      expect(readFileSync(path, 'utf8').includes('"tones"'), 'the download has no tones');
      await viewer.screenshot({ path: join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-03', 'download-1315.png'), animations: 'disabled' });
      await viewer.close();
      return `bands in the download: ${tones}`;
    });

    await step('"First steps" ticks every step, closes, and stays closed', async () => {
      await selectBlock(page, 'w5');
      await page.getByRole('button', { name: 'Move block down' }).click();
      await settled(page);
      await page.getByTestId('preview').click();
      await page.getByTestId('preview-overlay').waitFor();
      await page.keyboard.press('Escape');
      await page.getByTestId('preview-overlay').waitFor({ state: 'detached' });
      const count = await page.getByTestId('first-steps-count').innerText();
      expect(count === '6 of 6', `first steps: ${count}`);
      await shoot(page, 'first-steps-done.png');
      await page.getByTestId('first-steps-close').click();
      await page.reload({ waitUntil: 'load' });
      await settled(page);
      expect(await page.getByTestId('first-steps').count() === 0, 'first steps came back after a reload');
      expect(await page.locator('[data-testid=band]').count() === 2, 'section colours were not kept');
      return `${count}; closed after a reload, both bands kept`;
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
