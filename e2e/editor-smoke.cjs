/**
 * Layout editor, end to end in a real browser. Starts the editor (see e2e/editor-server.cjs) unless one is running.
 *
 *   node e2e/editor-smoke.cjs
 *
 * What it checks:
 *   1. A fresh browser opens on the sample page, laid out completely.
 *   2. New page; a heading and two paragraphs are typed in (Enter starts the next paragraph); every block is drawn.
 *   3. A picture from a local file (its shape is read from the file) and one from an address are added.
 *   4. Alt+ArrowUp moves a paragraph up; the drawn boxes follow the new order.
 *   5. A block dragged by its handle moves to the drop place.
 *   6. Input outside the spec limits shows a message and the block is left out; fixing it brings it back.
 *   7. Delete with the button; Backspace on an empty block deletes it.
 *   8. The verifier finds no violation in the layout.
 *   9. The page is saved; after a reload the same blocks come back in the same order, and the sample page is kept.
 *  10. A phone width and a heuristic change redraw the page.
 * No page error and no console error is allowed. Screenshots of the key steps go to docs/layout/e2e-screenshots/05/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot } = require('./editor-server.cjs');

const SVG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#7aa"/></svg>');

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

    const items = () => page.getByTestId('block-item');
    const order = () => items().evaluateAll((els) => els.map((el) => el.querySelector('textarea')?.value ?? `image:${el.dataset.blockId}`));
    const ids = () => items().evaluateAll((els) => els.map((el) => el.dataset.blockId));
    /** Block ids of the drawn boxes, top to bottom then left to right. */
    const drawn = () => page.locator('.lp-box').evaluateAll((els) => els
      .map((el) => ({ id: el.dataset.block, y: el.getBoundingClientRect().top, x: el.getBoundingClientRect().left }))
      .sort((a, b) => a.y - b.y || a.x - b.x).map((b) => b.id));
    const status = () => page.getByTestId('status').innerText();
    const laidOut = async (n) => {
      await settled(page);
      const text = await status();
      expect(text.includes(`${n} of ${n} blocks laid out`), `status: ${text}`);
      return text;
    };
    const lastText = () => page.getByRole('textbox', { name: 'Text', exact: true }).last();

    await step('a fresh browser opens on the sample page, fully laid out', async () => {
      await page.goto(`${editor.url}/?w=1280`, { waitUntil: 'load' });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await laidOut(13);
      expect((await page.locator('.lp-box').count()) > 0, 'no boxes drawn');
      return await status();
    });

    await step('new page: a heading and two paragraphs are typed in', async () => {
      await page.getByRole('button', { name: 'New page' }).click();
      await page.getByTestId('page-title').fill('Smoke page');
      await page.getByTestId('add-h1').click();
      await page.getByRole('textbox', { name: 'Heading 1 text' }).fill('Smoke heading');
      await page.getByTestId('add-text').click();
      await lastText().fill('First paragraph, typed by the smoke test.');
      await lastText().press('End');
      await lastText().press('Enter');
      await page.keyboard.type('Second paragraph.');
      expect(JSON.stringify(await order()) === JSON.stringify(['Smoke heading', 'First paragraph, typed by the smoke test.', 'Second paragraph.']), `order ${JSON.stringify(await order())}`);
      await laidOut(3);
      expect(JSON.stringify(await drawn()) === JSON.stringify(await ids()), 'drawn order differs from the list');
    });

    await step('pictures from a local file and from an address', async () => {
      const png = await page.screenshot({ clip: { x: 0, y: 0, width: 300, height: 200 } });
      await page.getByTestId('add-image').click();
      await page.getByLabel('Image file').last().setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: png });
      await page.getByText('Shape 3:2').waitFor({ timeout: 10_000 });
      await page.getByTestId('add-image').click();
      await page.getByLabel('Image address').last().fill(SVG);
      await page.getByRole('button', { name: 'Use' }).last().click();
      await page.getByText('Shape 4:3').waitFor({ timeout: 10_000 });
      await laidOut(5);
      const loaded = await page.locator('.lp-box img').evaluateAll((els) => els.filter((el) => el.complete && el.naturalWidth > 0).length);
      expect(loaded === 2, `${loaded} pictures drawn`);
      await shoot(page, 'smoke-typed-and-pictures.png');
    });

    await step('Alt+ArrowUp moves a paragraph up and the boxes follow', async () => {
      await page.getByRole('textbox', { name: 'Text', exact: true }).nth(1).focus();
      await page.keyboard.press('Alt+ArrowUp');
      const now = (await order()).slice(0, 3);
      expect(JSON.stringify(now) === JSON.stringify(['Smoke heading', 'Second paragraph.', 'First paragraph, typed by the smoke test.']), `order ${JSON.stringify(now)}`);
      await laidOut(5);
      expect(JSON.stringify(await drawn()) === JSON.stringify(await ids()), 'drawn order differs from the list');
    });

    await step('a block dragged by its handle moves to the drop place', async () => {
      const before = await ids();
      await page.getByTestId('drag-handle').nth(4).dragTo(items().nth(0), { targetPosition: { x: 40, y: 4 } });
      const after = await ids();
      expect(after[0] === before[4] && after[1] === before[0], `order ${after.join(',')} from ${before.join(',')}`);
      await laidOut(5);
      expect(JSON.stringify(await drawn()) === JSON.stringify(after), 'drawn order differs from the list');
      await shoot(page, 'smoke-reordered.png');
    });

    await step('input outside the spec limits is refused with a message', async () => {
      const paragraph = items().filter({ hasText: 'Second paragraph.' });
      await paragraph.locator('summary').click();
      await paragraph.getByLabel('Minimum width').fill('900');
      const alert = await paragraph.getByRole('alert').innerText();
      expect(/Minimum width/.test(alert), `message: ${alert}`);
      await settled(page);
      expect((await status()).includes('4 of 5 blocks laid out'), await status());
      await paragraph.getByLabel('Minimum width').fill('');
      await laidOut(5);
      const heading = page.getByRole('textbox', { name: 'Heading 1 text' });
      await heading.fill('Snow \u2603');
      const message = await items().filter({ has: heading }).getByRole('alert').innerText();
      expect(/U\+2603/.test(message), `message: ${message}`);
      await heading.fill('Smoke heading');
      return alert;
    });

    await step('delete by button and by Backspace on an empty block', async () => {
      const before = (await ids()).length;
      await items().filter({ has: page.getByLabel('Image address') }).first().getByRole('button', { name: 'Delete block' }).click();
      await lastText().click();
      await lastText().press('End');
      await lastText().press('Enter');
      expect((await ids()).length === before, 'Enter did not add a block');
      await page.keyboard.press('Backspace');
      expect((await ids()).length === before - 1, `${(await ids()).length} blocks`);
      await laidOut(4);
    });

    await step('the independent verifier finds no violation', async () => {
      await page.getByTestId('verify').click();
      await page.waitForFunction(() => /Verified|violation/.test(document.querySelector('[data-testid=verify-result]')?.textContent ?? ''));
      const text = await page.getByTestId('verify-result').innerText();
      expect(/0 violations/.test(text), text);
      return text;
    });

    let saved;
    await step('saved, and restored after a reload', async () => {
      saved = await order();
      await page.getByTestId('save-state').filter({ hasText: 'Saved' }).waitFor({ timeout: 5000 });
      await page.reload({ waitUntil: 'load' });
      await laidOut(4);
      const back = await order();
      expect(JSON.stringify(back.map((t) => t.replace(/^image:.*/, 'image'))) === JSON.stringify(saved.map((t) => t.replace(/^image:.*/, 'image'))), `restored ${JSON.stringify(back)}`);
      expect((await page.getByTestId('page-title').inputValue()) === 'Smoke page', 'title lost');
      const loaded = await page.locator('.lp-box img').evaluateAll((els) => Promise.all(els.map((el) => el.decode().then(() => el.naturalWidth > 0, () => false))));
      expect(loaded.length === 1 && loaded.every(Boolean), `pictures after reload: ${JSON.stringify(loaded)}`);
      const pages = await page.getByTestId('page-select').locator('option').allInnerTexts();
      expect(pages.length === 2, `pages: ${pages.join(', ')}`);
      await shoot(page, 'smoke-restored-after-reload.png');
      return `${back.length} blocks, ${pages.length} pages`;
    });

    await step('a phone width and another heuristic redraw the page', async () => {
      const wide = await page.locator('.lp-box').first().boundingBox();
      await page.getByTestId('device').selectOption({ index: 1 });
      await settled(page);
      const narrow = await page.getByTestId('page').getAttribute('data-width');
      expect(Number(narrow) < 500, `width ${narrow}`);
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
