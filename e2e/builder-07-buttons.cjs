/**
 * Buttons' labels and links (R48, docs/editor/buttons.md). Checks, on the Fernwood starter:
 *   1. The Block tab lists a hero's and a buttons block's buttons: label, "Links to" (Automatic names the guess),
 *      remove and "+ Button" (up to 3). A selected button's label can be typed on the canvas.
 *   2. Every kind of link can be chosen: a page, a section of this page, Add to cart (offered only on a page with a
 *      price), Email, Phone and a web address; a bad address is refused with a hint and flagged as broken.
 *   3. The canvas's tooltips name the real destination.
 *   4. In Preview each button goes where it was told (a page, a section, the cart, mailto:, tel:, a new tab), and so
 *      does the downloaded page.
 *   5. A link to a page or section that goes away is flagged in the Block tab and the outline; deleting a page that
 *      buttons link to says which.
 *   6. A choice is one undo step; the links survive a reload; a page without a chosen link is saved byte-identically.
 * Screenshots go to docs/layout/e2e-screenshots/builder-07-buttons/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock, openItem } = require('./editor-server.cjs');
const { GIFT, stepPreview, stepDownload } = require('./buttons-visit.cjs');

useShots('builder-07-buttons');
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const blur = (page) => page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
const savedPage = (page, title) => page.evaluate((t) => Object.keys(localStorage).sort().map((k) => `${k}=${localStorage.getItem(k)}`)
  .filter((e) => e.includes(`"title":"${t}"`)).join('\n'), title);
/** Button `i`'s field (label, link, address), its row opened first (R51: one row is open at a time). */
async function field(page, i, name) {
  await openItem(page.getByTestId(`button-summary-${i}`));
  return page.getByTestId(`button-${name}-${i}`);
}
const linkOf = (page, i) => field(page, i, 'link');
const chosen = async (page, i) => (await linkOf(page, i)).evaluate((s) => s.selectedOptions[0]?.textContent ?? '');

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await page.waitForFunction((width) => document.querySelector('[data-testid=page]')?.getAttribute('data-width') === String(width), w);
  await settled(page);
}

async function openPage(page, title) {
  const item = page.getByTestId('page-item').filter({ hasText: new RegExp(`^${title}$`) }).first();
  await item.click();
  await page.waitForFunction((t) => document.querySelector('[data-testid=page-title]')?.value === t, title);
  await settled(page);
}

async function chooseBlock(page, id) {
  await selectBlock(page, id);
  await panelTab(page, 'block');
  await page.getByTestId('buttons-field').waitFor();
}

/** Chooses a link by its option label and waits for the page to be saved with it. */
async function choose(page, i, label) {
  await (await linkOf(page, i)).selectOption({ label });
  await settled(page);
}

const tipOf = (page, id, i) => page.locator(`[data-testid=page] .lp-box[data-block="${id}"] [data-chip="${i}"]`).getAttribute('title');

async function stepList(page) {
  await setWidth(page, 1440);
  await shoot(page, 'home-before-1440.png');
  await setWidth(page, 390);
  await shoot(page, 'home-before-390.png');
  await setWidth(page, 1440);
  await chooseBlock(page, 'home-hero');
  await shoot(page, 'block-tab-before.png', page.getByTestId('block-tab'));
  const rows = await page.locator('[data-testid^=button-row-]').count();
  expect(rows === 2, `hero rows: ${rows}`);
  const labels = [await (await field(page, 0, 'label')).inputValue(), await (await field(page, 1, 'label')).inputValue()];
  expect(labels.join('|') === 'Shop coffee|Visit us', `labels: ${labels}`);
  const auto = [await chosen(page, 0), await chosen(page, 1)];
  expect(auto[0] === 'Automatic (Page: Shop)' && auto[1] === 'Automatic (Section: Visit us)', `automatic: ${auto.join(' | ')}`);
  const tips = [await tipOf(page, 'home-hero', 0), await tipOf(page, 'home-hero', 1)];
  expect(tips.join('|') === 'Links to Page: Shop|Links to Section: Visit us', `tooltips: ${tips}`);
  return `2 buttons listed; Automatic says ${auto.join(', ')}; tooltips agree`;
}

/** Click the selected hero's third button on the canvas and type its label. */
async function stepCanvasLabel(page) {
  await page.getByTestId('button-add').click();
  await settled(page);
  expect((await (await field(page, 2, 'label')).inputValue()) === 'Button 3', 'the added button is not "Button 3"');
  expect(await page.getByTestId('button-add').isDisabled(), 'Add button is not disabled at 3 buttons');
  const chip = page.locator('[data-testid=page] .lp-box[data-block="home-hero"] [data-chip="2"]');
  await chip.click();
  const editor = page.getByTestId('chip-editor');
  await editor.waitFor();
  await page.keyboard.press(`${MOD}+a`);
  await page.keyboard.type('Email us');
  await page.keyboard.press('Enter');
  await editor.waitFor({ state: 'detached' });
  await settled(page);
  const drawn = (await chip.innerText()).trim();
  expect(drawn === 'Email us', `canvas label: ${drawn}`);
  expect((await (await field(page, 2, 'label')).inputValue()) === 'Email us', 'the Block tab did not follow the canvas');
  return 'added a third button, typed "Email us" on the canvas; + Button disabled at 3';
}

async function stepHeroLinks(page) {
  await choose(page, 0, 'Coffee club');
  await choose(page, 1, 'Why it tastes better');
  await choose(page, 2, 'Email');
  await (await field(page, 2, 'address')).fill('not an address');
  await settled(page);
  await (await field(page, 2, 'address-error')).waitFor();
  const alert = (await page.locator('[data-testid=block-tab] .problem').innerText()).trim();
  expect(/"Email us" has an address that is not valid/.test(alert), `Block tab warning: ${alert}`);
  await page.locator('[data-testid=outline-item][data-block-id="home-hero"] .outline-warn').waitFor();
  await (await field(page, 2, 'address')).fill('hello@fernwood.example');
  await settled(page);
  expect((await page.locator('[data-testid=block-tab] .problem').count()) === 0, 'a valid address is still flagged');
  const tips = [];
  for (const i of [0, 1, 2]) tips.push(await tipOf(page, 'home-hero', i));
  expect(tips.join('|') === 'Links to Page: Coffee club|Links to Section: Why it tastes better|Links to Email: hello@fernwood.example', `tooltips: ${tips}`);
  await shoot(page, 'block-tab-after.png', page.getByTestId('block-tab'));
  await shoot(page, 'home-after-1440.png');
  await setWidth(page, 390);
  await shoot(page, 'home-after-390.png');
  await setWidth(page, 1440);
  return `hero → Coffee club, section "Why it tastes better", mailto; a bad address flagged, then fixed`;
}

async function stepClubLinks(page) {
  await openPage(page, 'Coffee club');
  await chooseBlock(page, 'club-join');
  await choose(page, 0, 'Phone');
  await (await field(page, 0, 'address')).fill('12');
  await settled(page);
  await (await field(page, 0, 'address-error')).waitFor();
  await (await field(page, 0, 'address')).fill('+1 555 0100');
  await choose(page, 1, 'Web address (new tab)');
  await (await field(page, 1, 'address')).fill('http://example.com/gift');
  await settled(page);
  await (await field(page, 1, 'address-error')).waitFor();
  await (await field(page, 1, 'address')).fill(GIFT);
  await page.getByTestId('button-add').click();
  await settled(page);
  await (await field(page, 2, 'label')).fill('Add the club');
  await choose(page, 2, 'Add to cart');
  await settled(page);
  expect((await page.locator('[data-testid=block-tab] .problem').count()) === 0, 'club links flagged');
  await openPage(page, 'Thank you');
  await chooseBlock(page, 'thanks-back');
  const offered = await (await linkOf(page, 0)).evaluate((s) => [...s.options].map((o) => o.textContent));
  expect(!offered.includes('Add to cart'), 'Add to cart is offered on a page without a price');
  return 'club → tel:, https (http refused), Add to cart; Thank you (no price) does not offer Add to cart';
}

async function stepBroken(page) {
  await openPage(page, 'Home');
  await chooseBlock(page, 'home-hero');
  await selectBlock(page, 'home-why');
  await page.keyboard.press('Delete');
  await settled(page);
  await chooseBlock(page, 'home-hero');
  const alert = (await page.locator('[data-testid=block-tab] .problem').innerText()).trim();
  expect(/"Visit us" goes to a section that was removed/.test(alert), `section warning: ${alert}`);
  await page.locator('[data-testid=outline-item][data-block-id="home-hero"] .outline-warn').waitFor();
  expect((await chosen(page, 1)) === 'A removed section (broken)', `select shows: ${await chosen(page, 1)}`);
  await blur(page);
  await page.keyboard.press(`${MOD}+z`);
  await settled(page);
  await chooseBlock(page, 'home-hero');
  expect((await page.locator('[data-testid=block-tab] .problem').count()) === 0, 'undoing the delete did not clear the warning');
  return 'a removed section is flagged in the Block tab, the outline and the select; undo clears it';
}

async function stepDeletePage(page) {
  await openPage(page, 'Shop');
  let message = '';
  page.once('dialog', (d) => { message = d.message(); d.dismiss(); });
  await page.getByTestId('tools').click();
  await page.getByTestId('delete-page').click();
  await page.waitForTimeout(200);
  expect(/These buttons link to it|This button links to it/.test(message) && /"Shop coffee" on Home/.test(message), `dialog: ${message}`);
  page.once('dialog', (d) => d.accept());
  if (!(await page.getByTestId('delete-page').isVisible())) await page.getByTestId('tools').click();
  await page.getByTestId('delete-page').click();
  await settled(page);
  await openPage(page, 'Home');
  await chooseBlock(page, 'home-hero');
  const alert = (await page.locator('[data-testid=block-tab] .problem').innerText()).trim();
  expect(/"Shop coffee" goes to a page that was deleted/.test(alert), `page warning: ${alert}`);
  return `the delete question named the button: ${message.split('\n').pop()}`;
}

async function stepUndo(page) {
  await openPage(page, 'Home');
  await chooseBlock(page, 'home-hero');
  await choose(page, 0, 'Shop');
  await choose(page, 0, 'Contact');
  await blur(page);
  await page.keyboard.press(`${MOD}+z`);
  await settled(page);
  expect((await chosen(page, 0)) === 'Shop', `after one undo: ${await chosen(page, 0)}`);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  await chooseBlock(page, 'home-hero');
  const after = [await chosen(page, 0), await chosen(page, 1), await chosen(page, 2)];
  expect(after.join('|') === 'Shop|Why it tastes better|Email', `after reload: ${after}`);
  return 'one undo per choice; links survive a reload';
}

/** A page whose buttons have no chosen link is saved as before; choosing one and going back to Automatic too. */
async function stepBytes(page) {
  await panelTab(page, 'style');
  await page.getByTestId('look-classic').click();
  await page.getByTestId('look-letter').click();
  await settled(page);
  await page.waitForTimeout(800);
  const before = await savedPage(page, 'Home');
  expect(!before.includes('"targets"'), 'a fresh Home stores targets');
  await chooseBlock(page, 'home-hero');
  await choose(page, 0, 'Contact');
  await page.waitForTimeout(800);
  expect((await savedPage(page, 'Home')).includes('"targets"'), 'the chosen link was not saved');
  await choose(page, 0, 'Automatic (Page: Shop)');
  await page.waitForTimeout(800);
  expect((await savedPage(page, 'Home')) === before, 'back to Automatic, the saved Home differs from before');
  return `saved Home byte-identical after a link and back to Automatic (${before.length} bytes)`;
}

async function main() {
  const { results, step } = stepper();
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
    await context.route('https://example.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>gift</p>' }));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await page.goto(`${editor.url}?w=1440`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    await step('a page without chosen links is saved byte-identically', () => stepBytes(page));
    await step('the Block tab lists the buttons, with Automatic naming the guess', () => stepList(page));
    await step('+ Button, and a selected button\'s label typed on the canvas', () => stepCanvasLabel(page));
    await step('a page, a section and an email; a bad address is flagged', () => stepHeroLinks(page));
    await step('phone, web address and Add to cart (only with a price)', () => stepClubLinks(page));
    await step('Preview: each button lands where it was told', () => stepPreview(page, context, openPage));
    if (await page.getByTestId('preview-overlay').count()) await page.getByTestId('exit-preview').click();
    await step('Download: each button lands where it was told', () => stepDownload(page, context, openPage));
    await step('a removed section is flagged', () => stepBroken(page));
    await step('one undo step per choice; links survive a reload', () => stepUndo(page));
    await step('deleting a page names the buttons that link to it; they are flagged', () => stepDeletePage(page));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
    await context.close();
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
