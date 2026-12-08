/**
 * Layout editor, end to end in a real browser. Starts the editor (see e2e/editor-server.cjs) unless one is running.
 *
 *   node e2e/editor-smoke.cjs
 *
 * What it checks:
 *   1. A fresh browser opens on the sample page, laid out completely.
 *   2. New page; a heading and two paragraphs are typed in on the page itself (Enter starts the next paragraph);
 *      every block is drawn.
 *   3. A picture from a local file (its shape is read from the file) and one from an address are added in the
 *      Block tab.
 *   4. Alt+ArrowUp moves a paragraph up; the drawn boxes follow the new order.
 *   5. A block dragged by its blue tab moves to the drop place.
 *   6. Input outside the spec limits shows a message and the block is left out; fixing it brings it back.
 *   7. Delete with the tab's button; Backspace on an empty block deletes it.
 *   8. The verifier finds no violation in the layout.
 *   9. The page is saved; after a reload the same blocks come back in the same order, and the sample page is kept.
 *  10. A phone width and a heuristic change redraw the page.
 * No page error and no console error is allowed. Screenshots of the key steps go to docs/layout/e2e-screenshots/05/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, tools, panelTab, outlineIds, drawnIds, selectBlock, boxOf } = require('./editor-server.cjs');

const SVG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#7aa"/></svg>');

/** The outline's labels in page order, e.g. 'Title "Smoke heading"'. */
const labels = (page) => page.getByTestId('outline-item').allInnerTexts();

async function expectOrder(page, parts) {
  const got = await labels(page);
  const ok = got.length >= parts.length && parts.every((part, i) => got[i].includes(part));
  expect(ok, `order ${JSON.stringify(got)}`);
}

async function sameOrder(page) {
  const drawn = await drawnIds(page);
  const listed = await outlineIds(page);
  expect(JSON.stringify(drawn) === JSON.stringify(listed), `drawn ${drawn.join(',')} but listed ${listed.join(',')}`);
}

/** The id of the block whose outline label contains `text`. */
const idOf = (page, text) => page.getByTestId('outline-item').filter({ hasText: text }).first().getAttribute('data-block-id');

async function main() {
  console.log('Layout editor smoke test');
  const editor = await startEditor();
  const browser = await chromium.launch();
  const errors = [];
  const { results, step } = stepper();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());
    const status = () => page.getByTestId('status').innerText();
    const laidOut = async (n) => {
      await settled(page);
      const text = await status();
      expect(text.includes(`${n} of ${n} blocks laid out`), `status: ${text}`);
      return text;
    };
    const editor$ = (name) => page.getByRole('textbox', { name, exact: true });

    await step('a fresh browser opens on the sample page, fully laid out', async () => {
      await page.goto(`${editor.url}/?w=1280`, { waitUntil: 'load' });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await laidOut(13);
      expect((await page.locator('.lp-box').count()) > 0, 'no boxes drawn');
      return await status();
    });

    await step('new page: a heading and two paragraphs are typed in on the page', async () => {
      await page.getByRole('button', { name: 'New page' }).click();
      await page.getByTestId('page-title').fill('Smoke page');
      await page.getByTestId('add-h1').click();
      await editor$('Heading 1 text').fill('Smoke heading');
      await page.getByTestId('add-text').click();
      await editor$('Text').fill('First paragraph, typed by the smoke test.');
      await editor$('Text').press('End');
      await editor$('Text').press('Enter');
      await page.keyboard.type('Second paragraph.');
      await expectOrder(page, ['Smoke heading', 'First paragraph', 'Second paragraph.']);
      await laidOut(3);
      await sameOrder(page);
    });

    await step('pictures from a local file and from an address', async () => {
      const png = await page.screenshot({ clip: { x: 0, y: 0, width: 300, height: 200 } });
      await page.getByTestId('add-image').click();
      await page.getByTestId('block-tab').getByLabel('Image file').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: png });
      await page.getByText('Shape 3:2').waitFor({ timeout: 10_000 });
      await panelTab(page, 'add');
      await page.getByTestId('add-image').click();
      await page.getByTestId('block-tab').getByLabel('Image address').fill(SVG);
      await page.getByTestId('block-tab').getByRole('button', { name: 'Use' }).click();
      await page.getByText('Shape 4:3').waitFor({ timeout: 10_000 });
      await laidOut(5);
      const loaded = await page.locator('.lp-box img').evaluateAll((els) => els.filter((el) => el.complete && el.naturalWidth > 0).length);
      expect(loaded === 2, `${loaded} pictures drawn`);
      await shoot(page, 'smoke-typed-and-pictures.png');
    });

    await step('Alt+ArrowUp moves a paragraph up and the boxes follow', async () => {
      await boxOf(page, await idOf(page, 'Second paragraph')).click();
      await editor$('Text').press('Alt+ArrowUp');
      await expectOrder(page, ['Smoke heading', 'Second paragraph.', 'First paragraph']);
      await editor$('Text').press('Escape');
      await laidOut(5);
      await sameOrder(page);
    });

    await step('a block dragged by its blue tab moves to the drop place', async () => {
      const before = await outlineIds(page);
      await selectBlock(page, before[4]);
      const first = await boxOf(page, before[0]).boundingBox();
      await page.getByTestId('block-tab-handle').dragTo(page.getByTestId('canvas-stage'), { targetPosition: { x: first.x - (await page.getByTestId('canvas-stage').boundingBox()).x + 20, y: first.y - (await page.getByTestId('canvas-stage').boundingBox()).y + 2 } });
      const after = await outlineIds(page);
      expect(after[0] === before[4] && after[1] === before[0], `order ${after.join(',')} from ${before.join(',')}`);
      await laidOut(5);
      await sameOrder(page);
      await shoot(page, 'smoke-reordered.png');
    });

    await step('input outside the spec limits is refused with a message', async () => {
      await selectBlock(page, await idOf(page, 'Second paragraph'));
      await panelTab(page, 'block');
      const tab = page.getByTestId('block-tab');
      await tab.getByLabel('Minimum width').fill('900');
      const alert = await tab.getByRole('alert').innerText();
      expect(/Minimum width/.test(alert), `message: ${alert}`);
      await settled(page);
      expect((await status()).includes('4 of 5 blocks laid out'), await status());
      await tab.getByLabel('Minimum width').fill('');
      await laidOut(5);
      await selectBlock(page, await idOf(page, 'Smoke heading'));
      await tab.getByLabel('Block text').fill('Snow \u2603');
      const message = await tab.getByRole('alert').innerText();
      expect(/U\+2603/.test(message), `message: ${message}`);
      await tab.getByLabel('Block text').fill('Smoke heading');
      return alert;
    });

    await step('delete by the tab button and by Backspace on an empty block', async () => {
      const ids = await outlineIds(page);
      const svg = await page.locator('.lp-box img').evaluateAll((els) => els.find((el) => el.src.startsWith('data:image/svg'))?.closest('.lp-box')?.dataset.block);
      await selectBlock(page, svg);
      await page.getByTestId('selection').getByRole('button', { name: 'Delete' }).click();
      expect((await outlineIds(page)).length === ids.length - 1, 'the picture was not deleted');
      await boxOf(page, await idOf(page, 'First paragraph')).click();
      await editor$('Text').press('End');
      await editor$('Text').press('Enter');
      expect((await outlineIds(page)).length === ids.length, 'Enter did not add a block');
      await page.keyboard.press('Backspace');
      expect((await outlineIds(page)).length === ids.length - 1, `${(await outlineIds(page)).length} blocks`);
      await page.keyboard.press('Escape');
      await laidOut(4);
    });

    await step('the independent verifier finds no violation', async () => {
      await tools(page);
      await page.getByTestId('verify').click();
      await page.waitForFunction(() => /Verified|violation/.test(document.querySelector('[data-testid=verify-result]')?.textContent ?? ''));
      const text = await page.getByTestId('verify-result').innerText();
      expect(/0 violations/.test(text), text);
      await page.keyboard.press('Escape');
      return text;
    });

    await step('saved, and restored after a reload', async () => {
      const saved = await labels(page);
      await page.getByTestId('save-state').filter({ hasText: 'Saved' }).waitFor({ timeout: 5000 });
      await page.reload({ waitUntil: 'load' });
      await laidOut(4);
      const back = await labels(page);
      expect(JSON.stringify(back) === JSON.stringify(saved), `restored ${JSON.stringify(back)}`);
      expect((await page.getByTestId('page-title').inputValue()) === 'Smoke page', 'title lost');
      const loaded = await page.locator('.lp-box img').evaluateAll((els) => Promise.all(els.map((el) => el.decode().then(() => el.naturalWidth > 0, () => false))));
      expect(loaded.length === 1 && loaded.every(Boolean), `pictures after reload: ${JSON.stringify(loaded)}`);
      const pages = await page.getByTestId('page-item').allInnerTexts();
      expect(pages.length === 2, `pages: ${pages.join(', ')}`);
      await shoot(page, 'smoke-restored-after-reload.png');
      return `${back.length} blocks, ${pages.length} pages`;
    });

    await step('a phone width and another heuristic redraw the page', async () => {
      const wide = await page.locator('.lp-box').first().boundingBox();
      await page.getByTestId('device-phone').click();
      await settled(page);
      const narrow = await page.getByTestId('page').getAttribute('data-width');
      expect(Number(narrow) < 500, `width ${narrow}`);
      await panelTab(page, 'style');
      await page.getByTestId('heuristic').selectOption({ index: 3 });
      await laidOut(4);
      const box = await page.locator('.lp-box').first().boundingBox();
      expect(wide && box && box.width !== wide.width, 'boxes did not change');
      return `${narrow} px: ${await status()}`;
    });

    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `All ${results.length} steps passed.` : `${failed.length} of ${results.length} steps failed.`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
