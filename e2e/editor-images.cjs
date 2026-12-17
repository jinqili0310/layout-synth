/**
 * Layout editor: pictures and the input limits, end to end in a real browser. Starts the editor (see
 * e2e/editor-server.cjs) unless one is running.
 *
 *   node e2e/editor-images.cjs
 *
 * What it checks:
 *   1. Pictures from local files are measured (shape in lowest terms), kept in IndexedDB and stored in the page
 *      as `local:<id>`, so localStorage holds no picture data.
 *   2. The crop tolerance slider offers only the range the spec allows for the shape: a 2:3 portrait must be
 *      croppable to a square, so its slider is fixed at 50%.
 *   3. Out-of-limit input is refused with a message. A picture wider than 4:1 or taller than 2:3, or an address
 *      over 2,048 characters, is not applied: the new image keeps its generated placeholder picture and stays on
 *      the page. A heading over 200 characters, a word too wide for a column, and minimum and maximum widths
 *      outside the spec leave the block off the page; fixing the input brings it back.
 *   4. After a reload the pictures come back from IndexedDB, decoded at their stored size, and the verifier
 *      finds no violation.
 *   5. Deleting the page deletes its pictures from IndexedDB.
 * Screenshots of the key steps go to docs/layout/e2e-screenshots/05/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, saysLaidOut, shoot, openTab, laidOut, verifyNow, tools, panelTab, selectBlock } = require('./editor-server.cjs');

/** A PNG file of the given size drawn by the browser: a gradient so a crop is visible. */
async function png(page, width, height, from, to) {
  const url = await page.evaluate(({ width, height, from, to }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, from);
    gradient.addColorStop(1, to);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    return canvas.toDataURL('image/png');
  }, { width, height, from, to });
  return { name: `picture-${width}x${height}.png`, mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') };
}

/** A screenshot of the whole builder with a window tall enough to show every block of this short page. */
async function shootTall(page, name) {
  await page.setViewportSize({ width: 1280, height: 1300 });
  await settled(page);
  await shoot(page, name);
  await page.setViewportSize({ width: 1280, height: 800 });
}

const storedImages = (page) => page.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('layout-editor-images', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('images');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const request = open.result.transaction('images').objectStore('images').getAllKeys();
    request.onsuccess = () => { open.result.close(); resolve(request.result.map(String)); };
  };
}));

/** The stored record of the page titled `title`. */
const storedPage = (page, title) => page.evaluate((title) => Object.keys(localStorage)
  .filter((k) => k.startsWith('layout-editor:page:'))
  .map((k) => localStorage.getItem(k) ?? '')
  .find((text) => JSON.parse(text).title === title) ?? '', title);

/** The Block tab of the selected block. */
const blockTab = (page) => page.getByTestId('block-tab');

/** Adds a picture from `file` after the selection; returns the new block's id. The Block tab shows it. */
async function addPicture(page, file) {
  await panelTab(page, 'add');
  await page.getByTestId('add-image').click();
  await blockTab(page).getByLabel('Image file').setInputFiles(file);
  await page.waitForFunction(() => !document.querySelector('.image-fields .hint'));
  return blockTab(page).getAttribute('data-block-id');
}

async function pictures(page) {
  const wide = await addPicture(page, await png(page, 1200, 400, '#6a8dff', '#ffd36a'));
  await blockTab(page).getByText('Shape 3:1').waitFor();
  await blockTab(page).getByLabel('Image description').fill('A wide gradient');
  const portrait = await addPicture(page, await png(page, 400, 600, '#ff7a9a', '#7affd1'));
  await blockTab(page).getByText('Shape 2:3').waitFor();
  await blockTab(page).getByLabel('Image description').fill('A portrait gradient');
  await laidOut(page, 3);
  const slider = blockTab(page).getByLabel('Crop tolerance');
  const range = [await slider.getAttribute('min'), await slider.getAttribute('max'), await slider.inputValue()];
  expect(range.join() === '50,50,50', `2:3 crop slider min,max,value = ${range}`);
  await selectBlock(page, wide);
  const wideSlider = blockTab(page).getByLabel('Crop tolerance');
  const wideRange = [await wideSlider.getAttribute('min'), await wideSlider.getAttribute('max')];
  expect(wideRange.join() === '10,50', `3:1 crop slider min,max = ${wideRange}`);
  await wideSlider.fill('30');
  await blockTab(page).getByText('May crop up to 30%').waitFor();
  await laidOut(page, 3);
  await page.getByTestId('save-state').filter({ hasText: 'Saved' }).waitFor({ timeout: 5000 });
  const keys = await storedImages(page);
  expect(keys.length === 2, `IndexedDB holds ${keys.length} pictures`);
  const text = await storedPage(page, 'Pictures');
  expect(text !== '', 'the page is not in localStorage');
  expect(keys.every((k) => text.includes(`local:${k}`)), 'the page does not refer to its pictures by local: id');
  expect(!text.includes('data:image'), 'localStorage holds picture data');
  expect(portrait !== wide, 'the two pictures are one block');
  await shoot(page, 'images-local-files.png');
  return `IndexedDB keys ${keys.join(', ')}; the stored page is ${text.length} characters, with no picture data`;
}

async function refusedPicture(page, file, pattern) {
  const id = await addPicture(page, file);
  const alert = await blockTab(page).getByRole('alert').innerText();
  expect(pattern.test(alert), `message: ${alert}`);
  return { id, alert };
}

async function badPictures(page) {
  const blocks = await page.getByTestId('outline-item').count();
  const wide = await refusedPicture(page, await png(page, 1000, 200, '#888', '#ccc'), /5:1, wider than 4:1/);
  const tall = await refusedPicture(page, await png(page, 200, 400, '#888', '#ccc'), /1:2, taller than 2:3/);
  await panelTab(page, 'add');
  await page.getByTestId('add-image').click();
  const address = await blockTab(page).getAttribute('data-block-id');
  await blockTab(page).getByLabel('Image address').fill(`https://example.com/${'a'.repeat(2100)}.png`);
  await blockTab(page).getByRole('button', { name: 'Use' }).click();
  const long = await blockTab(page).getByRole('alert').innerText();
  expect(/at most 2048 are allowed/.test(long), `message: ${long}`);
  await settled(page);
  const status = await page.getByTestId('status').innerText();
  expect(saysLaidOut(status, blocks + 3), `status: ${status}`);
  for (const id of [address, tall.id, wide.id]) {
    const kept = page.locator(`[data-testid=page] .lp-box[data-block="${id}"] svg.lp-pic`);
    expect((await kept.count()) === 1, `${id} lost its placeholder picture after a refused input`);
  }
  await shootTall(page, 'refused-pictures.png');
  for (const id of [address, tall.id, wide.id]) {
    await selectBlock(page, id);
    await blockTab(page).getByRole('button', { name: 'Delete block' }).click();
  }
  await laidOut(page, 3);
  return [wide.alert, tall.alert, long].map((a) => a.split('.')[0]).join(' | ');
}

/** Types `value` into the block on the page and returns the Block tab's message about it. */
async function refusedText(page, label, value, pattern) {
  await page.getByRole('textbox', { name: label, exact: true }).fill(value);
  const id = await outlineSelected(page);
  await panelTab(page, 'block');
  const alert = await blockTab(page).getByRole('alert').innerText();
  expect(pattern.test(alert), `${label}: ${alert}`);
  return { id, alert };
}

const outlineSelected = (page) => page.locator('[data-testid=outline-item].on').getAttribute('data-block-id');

async function badText(page) {
  await panelTab(page, 'add');
  await page.getByTestId('add-h2').click();
  const heading = await refusedText(page, 'Heading 2 text', 'H'.repeat(201), /Too long/);
  await panelTab(page, 'add');
  await page.getByTestId('add-text').click();
  const word = await refusedText(page, 'Text', `A ${'W'.repeat(40)} word.`, /word is too long/);
  await blockTab(page).getByLabel('Block text').fill('Fixed text.');
  await blockTab(page).getByLabel('Minimum width').fill('300');
  const min = await blockTab(page).getByRole('alert').innerText();
  expect(/Minimum width must be a whole number from 0 to 224/.test(min), min);
  await blockTab(page).getByLabel('Minimum width').fill('');
  await blockTab(page).getByLabel('Maximum width').fill('500');
  const max = await blockTab(page).getByRole('alert').innerText();
  expect(/Maximum width must be a whole number of at least 720/.test(max), max);
  await settled(page);
  expect(saysLaidOut(await page.getByTestId('status').innerText(), 3, 5), await page.getByTestId('status').innerText());
  await shootTall(page, 'refused-text-and-widths.png');
  await blockTab(page).getByLabel('Maximum width').fill('');
  await selectBlock(page, heading.id);
  await blockTab(page).getByLabel('Block text').fill('Fixed heading');
  await laidOut(page, 5);
  expect(word.id !== heading.id, 'the heading and the paragraph are one block');
  return [heading.alert, word.alert, min, max].map((a) => a.split('.')[0]).join(' | ');
}

async function reloadKeepsPictures(page) {
  const before = await storedImages(page);
  await page.getByTestId('save-state').filter({ hasText: 'Saved' }).waitFor({ timeout: 5000 });
  await page.reload({ waitUntil: 'load' });
  await laidOut(page, 5);
  const sizes = await page.locator('.lp-box img').evaluateAll((els) => Promise.all(els.map((el) => el.decode().then(() => `${el.naturalWidth}x${el.naturalHeight}`, () => 'broken'))));
  expect(sizes.sort().join() === '1200x400,400x600', `pictures after reload: ${sizes}`);
  expect((await storedImages(page)).sort().join() === before.sort().join(), 'IndexedDB changed across the reload');
  const result = await verifyNow(page);
  expect(/^Verified: 0 violations/.test(result), result);
  await page.keyboard.press('Escape');
  await shoot(page, 'images-after-reload.png');
  return `${sizes.join(', ')}; ${result}`;
}

async function deletePageDropsPictures(page) {
  await tools(page);
  await page.getByRole('button', { name: 'Delete page' }).click();
  await settled(page);
  await page.waitForFunction(() => new Promise((resolve) => {
    const open = indexedDB.open('layout-editor-images', 1);
    open.onsuccess = () => {
      const request = open.result.transaction('images').objectStore('images').count();
      request.onsuccess = () => { open.result.close(); resolve(request.result === 0); };
    };
  }), null, { timeout: 5000 });
  return `${(await storedImages(page)).length} pictures left in IndexedDB`;
}

async function main() {
  console.log('Layout editor pictures and input limits');
  const editor = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    const { page, errors } = await openTab(browser, `${editor.url}/?sample=engine&w=1024`);
    await laidOut(page, 13);
    await page.getByRole('button', { name: 'New page' }).click();
    await page.getByTestId('page-title').fill('Pictures');
    await page.getByTestId('add-h1').click();
    await page.getByRole('textbox', { name: 'Heading 1 text' }).fill('Pictures from files');
    await page.keyboard.press('Escape');
    await step('pictures from local files are kept in IndexedDB, not localStorage', () => pictures(page));
    await step('pictures outside 2:3 to 4:1 and over-long addresses are refused', () => badPictures(page));
    await step('over-long text and widths outside the spec are refused, fixing them brings the blocks back', () => badText(page));
    await step('after a reload the pictures come back from IndexedDB and verify clean', () => reloadKeepsPictures(page));
    await step('deleting the page deletes its pictures', () => deletePageDropsPictures(page));
    await step('no page or console errors', () => expect(errors.length === 0, errors.join('\n')));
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
