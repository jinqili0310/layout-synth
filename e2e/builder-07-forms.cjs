/**
 * Forms with conditions (R46, SPEC 2.5 Forms, docs/editor/forms.md). On the starter's Contact form:
 *   1. The Block tab builds a conditional section: "+ Section", its title, "Only show when…" What's it about? is
 *      Other, and its question made required. The canvas badges it "Shown when What's it about? is Other", and
 *      Verify, which checks every visibility state of the form, finds 0 violations.
 *   2. Try answers on the canvas: answering Other draws the section, Show all draws everything again.
 *   3. Undo takes back the last edit in one step and Redo puts it back; after a reload the section and its
 *      condition are still there.
 *   4. In Preview at 1440, 820 and 390: the section is hidden; choosing Other shows it and the page re-flows (it gets
 *      taller and the page as drawn verifies with 0 violations); choosing Order hides it again and shows the order
 *      number instead, again with 0 violations.
 *   5. Send with shown required questions empty stays on the page, marks them, and changes no height; a hidden
 *      required question (the wholesale company) does not hold Send back.
 *   6. What is sent holds only shown questions: an order number typed and then hidden is not sent.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-forms/
 * (and SESSION_FILES, when set).
 */
const { chromium } = require('playwright');
const { copyFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { startEditor, stepper, expect, settled, shoot, useShots, laidOut, outlineIds, verifyNow, panelTab, selectBlock, openTab, openItem } = require('./editor-server.cjs');
const { verifyCli } = require('./layout/harness.cjs');

useShots('builder-07-forms');
const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-forms');
const FORM = 'contact-form';
const TOPIC = "What's it about?";
const BADGE = `Shown when ${TOPIC} is Other`;
const DEVICES = [['laptop', 1440], ['tablet', 820], ['phone', 390]];

const frameOf = (page) => page.frameLocator('[data-testid=preview-frame]');
const entry = (page, id) => page.locator(`[data-testid=form-entry][data-entry-id="${id}"]`);
const storedForm = (page) => page.evaluate((id) => {
  const index = JSON.parse(localStorage.getItem('layout-editor:index') ?? '{}');
  const blocks = JSON.parse(localStorage.getItem(`layout-editor:page:${index.current}`) ?? '{}').blocks ?? [];
  return blocks.find((b) => b.id === id);
}, FORM);
/** The stored entry once `ok` holds for it (edits are saved a moment after they are made), or its last value. */
async function storedEntry(page, id, ok) {
  let last;
  for (let i = 0; i < 30; i++) {
    last = (await storedForm(page))?.fields.find((e) => e.id === id);
    if (ok(last)) return last;
    await page.waitForTimeout(100);
  }
  return last;
}

async function openContact(page) {
  await page.getByTestId('page-item').filter({ hasText: /^\s*Contact\s*$/ }).click();
  await settled(page);
  await laidOut(page, (await outlineIds(page)).length);
  await selectBlock(page, FORM);
  await panelTab(page, 'block');
}

async function stepBuild(page) {
  await openContact(page);
  await shoot(page, 'before-editor.png');
  await page.getByTestId('add-section').click();
  const section = entry(page, 'more-details');
  await section.waitFor();
  const title = section.getByLabel(/^Section \d+ title$/);
  await title.fill('Tell us more');
  await section.getByTestId('add-condition').click();
  await section.getByLabel(/^Section \d+ rule 1 answer$/).selectOption('Other');
  const details = entry(page, 'details');
  await openItem(details.getByTestId('form-entry-summary'));
  await details.getByLabel(/^Field \d+ label$/).fill('What else?');
  await details.getByLabel(/^Field \d+ required$/).check();
  await settled(page);
  await openItem(section.getByTestId('form-entry-summary'));
  const words = await section.getByTestId('condition-text').innerText();
  expect(words === BADGE, `condition: ${words}`);
  const badge = page.locator('[data-testid=when-badge][data-entry=more-details]');
  await badge.waitFor({ timeout: 10_000 });
  expect((await badge.innerText()) === BADGE, `badge: ${await badge.innerText()}`);
  const rule = '{"rules":[{"field":"topic","op":"is","value":"Other"}]}';
  const kept = await storedEntry(page, 'more-details', (e) => e?.section === 'Tell us more' && JSON.stringify(e.when) === rule);
  expect(kept?.section === 'Tell us more' && JSON.stringify(kept.when) === rule, `stored: ${JSON.stringify(kept)}`);
  const result = await verifyNow(page);
  expect(/Verified: 0 violations/.test(result), `verify: ${result}`);
  await page.keyboard.press('Escape');
  await selectBlock(page, FORM);
  await panelTab(page, 'block');
  await shoot(page, 'after-editor-show-all.png');
  return `section "Tell us more" when topic is Other; badge "${BADGE}"; ${result}`;
}

const canvasText = (page) => page.locator('[data-testid=page] .lp-box[data-block=contact-form]').innerText();

async function stepTry(page) {
  const tryBox = page.getByTestId('try-answers');
  await tryBox.getByLabel('Try answers').check();
  await settled(page);
  expect(!/Tell us more/.test(await canvasText(page)), 'Try answers with nothing chosen still draws the section');
  expect((await page.locator('[data-testid=when-badge]').count()) === 0, 'badges while trying answers');
  await tryBox.getByLabel(`Answer ${TOPIC}`).selectOption('Other');
  await settled(page);
  expect(/Tell us more/.test(await canvasText(page)) && !/Order number/.test(await canvasText(page)), 'Other did not draw the section alone');
  await shoot(page, 'after-editor-try-other.png');
  await tryBox.getByLabel('Show all').check();
  await settled(page);
  expect(/Tell us more/.test(await canvasText(page)) && /Order number/.test(await canvasText(page)), 'Show all did not draw everything');
  return 'nothing chosen: hidden; Other: shown; Show all: everything';
}

async function stepUndoReload(page) {
  await page.mouse.click(2, 300);
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
  const undone = await storedEntry(page, 'details', (e) => e?.required !== true);
  expect(undone && undone.required !== true && undone.label === 'What else?', `undo: ${JSON.stringify(undone)}`);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await settled(page);
  expect((await storedEntry(page, 'details', (e) => e?.required === true))?.required === true, 'redo did not make it required again');
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  await selectBlock(page, FORM);
  await panelTab(page, 'block');
  await openItem(entry(page, 'more-details').getByTestId('form-entry-summary'));
  const words = await entry(page, 'more-details').getByTestId('condition-text').innerText();
  expect(words === BADGE, `after reload: ${words}`);
  await page.locator('[data-testid=when-badge][data-entry=more-details]').waitFor({ timeout: 10_000 });
  return 'undo: not required (one step); redo: required; reload: section and condition kept';
}

/** The page as the frame drew it in its current state; the verifier's CLI checks it with its layout. */
async function verifyDrawn(page, dir, name) {
  const drawn = await frameOf(page).locator('html').evaluate(() => window.lpDrawn);
  const pagePath = join(dir, `${name}.page.json`);
  const layoutPath = join(dir, `${name}.layout.json`);
  writeFileSync(pagePath, JSON.stringify(drawn.page));
  writeFileSync(layoutPath, JSON.stringify(drawn.layout));
  const report = JSON.parse(verifyCli([pagePath, layoutPath, '--json']).out);
  expect(report.violations.length === 0, `${name}: ${report.violations.length} violations: ${JSON.stringify(report.violations.slice(0, 2))}`);
  return drawn.page.blocks.find((b) => b.id === FORM).fields.map((e) => (typeof e === 'string' ? e : e.id));
}

async function stateChange(page, before) {
  await page.waitForFunction((was) => {
    const doc = document.querySelector('[data-testid=preview-frame]')?.contentDocument;
    return doc?.getElementById('page')?.dataset.formState !== was;
  }, before, { timeout: 10_000 });
  await page.waitForTimeout(300);
}

const frameState = async (page) => frameOf(page).locator('#page').evaluate((p) => ({ key: p.dataset.formState, height: p.getBoundingClientRect().height }));

async function openPreview(page) {
  await page.getByTestId('preview').click();
  await frameOf(page).locator(`[data-block=${FORM}]`).waitFor({ timeout: 60_000 });
}

async function choose(page, option) {
  const before = await frameState(page);
  await frameOf(page).locator(`[data-block=${FORM}]`).getByLabel(`${TOPIC}: ${option}`, { exact: true }).check();
  await stateChange(page, before.key);
  return frameState(page);
}

async function stepPreview(page) {
  const dir = mkdtempSync(join(tmpdir(), 'builder-07-forms-'));
  await openPreview(page);
  const out = [];
  for (const [device, width] of DEVICES) {
    await page.getByTestId(`preview-device-${device}`).click();
    await frameOf(page).locator(`#page[data-width="${width}"]`).waitFor({ timeout: 10_000 });
    const form = frameOf(page).locator(`[data-block=${FORM}]`);
    const hidden = await verifyDrawn(page, dir, `${width}-hidden`);
    expect(!hidden.includes('more-details') && (await form.getByLabel('What else?', { exact: true }).count()) === 0, `${width}: the section shows before Other`);
    const start = await frameState(page);
    if (width === 1440) await shoot(page, 'after-preview-1440-hidden.png');
    const other = await choose(page, 'Other');
    const shown = await verifyDrawn(page, dir, `${width}-other`);
    expect(shown.includes('more-details') && shown.includes('details') && (await form.getByLabel('What else?', { exact: true }).isVisible()), `${width}: Other did not show the section`);
    expect(other.height > start.height, `${width}: the page did not grow (${start.height} → ${other.height})`);
    await shoot(page, `after-preview-${width}-other.png`);
    const order = await choose(page, 'Order');
    const back = await verifyDrawn(page, dir, `${width}-order`);
    expect(!back.includes('more-details') && back.includes('order'), `${width}: Order did not hide the section: ${back.join(',')}`);
    if (width === 1440) await shoot(page, 'after-preview-1440-order.png');
    out.push(`${width}: hidden ${start.height}px → Other ${other.height}px → Order ${order.height}px, 0 violations ×3`);
  }
  return out.join('; ');
}

async function stepRequired(page) {
  await page.getByTestId('preview-device-laptop').click();
  const frame = frameOf(page);
  const form = frame.locator(`[data-block=${FORM}]`);
  await choose(page, 'Wholesale');
  await form.getByLabel('Name', { exact: true }).fill('Ada Visitor');
  await choose(page, 'Other');
  const before = await frameState(page);
  await form.locator('button[type=submit]').click();
  await page.waitForTimeout(200);
  const missing = (await form.getAttribute('data-missing')) ?? '';
  const after = await frameState(page);
  expect(missing.split(' ').sort().join(' ') === 'details email', `missing: "${missing}"`);
  expect(after.height === before.height, `validation changed the height: ${before.height} → ${after.height}`);
  expect((await page.getByTestId('preview-page').innerText()) === 'Contact', 'Send left the page with questions unanswered');
  expect((await form.getByLabel('Email', { exact: true }).getAttribute('aria-invalid')) === 'true', 'Email is not marked');
  await shoot(page, 'after-preview-required.png');
  return `Send held back: ${missing} (the hidden company was not asked for); height kept at ${after.height}px`;
}

async function stepSent(page) {
  const form = frameOf(page).locator(`[data-block=${FORM}]`);
  await choose(page, 'Order');
  await form.getByLabel('Order number', { exact: true }).fill('F-1042');
  await choose(page, 'Other');
  await form.getByLabel('Email', { exact: true }).fill('ada@example.com');
  await form.getByLabel('What else?', { exact: true }).fill('Gift wrap, please');
  await form.locator('button[type=submit]').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=preview-page]')?.textContent === 'Thank you', null, { timeout: 10_000 });
  const sent = await frameOf(page).locator('html').evaluate(() => window.lpSent?.at(-1));
  const keys = Object.keys(sent?.answers ?? {}).sort().join(',');
  expect(sent?.block === FORM && keys === 'details,email,name,topic' && sent.answers.order === undefined, `sent: ${JSON.stringify(sent)}`);
  await page.getByTestId('exit-preview').click();
  return `sent ${keys}; the hidden order number was not sent`;
}

function saveCopies() {
  const extra = process.env.SESSION_FILES;
  if (!extra) return;
  mkdirSync(extra, { recursive: true });
  for (const name of readdirSync(SHOTS)) copyFileSync(join(SHOTS, name), join(extra, `builder-07-forms-${name}`));
}

async function main() {
  const editor = await startEditor();
  const browser = await chromium.launch();
  const { step, results } = stepper();
  try {
    const { page, errors } = await openTab(browser, `${editor.url}/?w=1440`, { width: 1280, height: 800 });
    await settled(page);
    await step('the Block tab builds a section shown when the topic is Other; badge; Verify checks every state', () => stepBuild(page));
    await step('Try answers draws the form in a chosen state; Show all draws everything', () => stepTry(page));
    await step('undo and redo are one step each, and a reload keeps the section and its condition', () => stepUndoReload(page));
    await step('in Preview at 1440, 820 and 390 the section shows and hides with its answer, 0 violations each time', () => stepPreview(page));
    await step('Send asks for the shown required questions only, and changes no height', () => stepRequired(page));
    await step('only shown questions are sent', () => stepSent(page));
    await step('no page or console errors', async () => expect(errors.length === 0, errors.slice(0, 3).join(' | ')));
  } finally {
    await browser.close();
    await editor.stop();
  }
  saveCopies();
  const failed = results.filter((r) => !r.ok);
  console.log(`builder-07-forms: ${failed.length === 0 ? `all ${results.length} steps passed` : `${failed.length} of ${results.length} steps failed`}`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
