/**
 * The side panel's repeated-item editors (R51, docs/editor/panel.md). Checks, on the Fernwood starter:
 *   1. Opening and closing rows saves nothing: an unedited site stays byte-identical.
 *   2. A hero's buttons are compact summaries ("Shop coffee → Shop page"), all closed, with a small icon-only remove
 *      button that has an aria-label, at the right, level with its summary.
 *   3. One row is open at a time; its fields are full width; rows are spaced apart and "Add button" is set apart
 *      from the list; Add opens the new button, and adding is one undo step; a web address shows as "google.com ↗".
 *   4. The footer's Help links and social links, and a form's questions, follow the same pattern.
 *   5. A label too long for one line ("Join the coffee club") still lays the hero out at 1280 and 390, shortened
 *      with "...", with a hint at the field and a warning on the closed row.
 *   6. Nothing in the panel overflows sideways, with the page at 390 and in a 260 px wide panel.
 * Screenshots go to docs/layout/e2e-screenshots/builder-07-panel-ux/, prefixed by SHOTS_PREFIX (default "after").
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock, openItem, boxOf } = require('./editor-server.cjs');

useShots('builder-07-panel-ux');
const PREFIX = process.env.SHOTS_PREFIX || 'after';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const LONG = 'Join the coffee club';
const saved = (page) => page.evaluate(() => Object.keys(localStorage).sort().map((k) => `${k}=${localStorage.getItem(k)}`).join('\n'));
const rect = (loc) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });
const openRows = (page, list) => page.locator(`[data-testid=${list}] .item-row.open`).count();

async function undo(page) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(`${MOD}+z`);
  await settled(page);
}

async function openPage(page, title) {
  await page.getByTestId('page-item').filter({ hasText: new RegExp(`^${title}$`) }).first().click();
  await page.waitForFunction((t) => document.querySelector('[data-testid=page-title]')?.value === t, title);
  await settled(page);
}

async function blockTab(page, id, testId) {
  await selectBlock(page, id);
  await panelTab(page, 'block');
  await page.getByTestId(testId).waitFor();
}

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await page.waitForFunction((width) => document.querySelector('[data-testid=page]')?.getAttribute('data-width') === String(width), w);
  await settled(page);
}

async function stepBytes(page) {
  const before = await saved(page);
  await blockTab(page, 'home-hero', 'buttons-field');
  for (const i of [0, 1, 0]) await openItem(page.getByTestId(`button-summary-${i}`));
  await page.getByTestId('button-summary-0').click();
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  expect((await saved(page)) === before, 'opening and closing rows changed what is saved');
  return `${before.length} bytes unchanged`;
}

async function stepSummaries(page) {
  await blockTab(page, 'home-hero', 'buttons-field');
  await shoot(page, `${PREFIX}-buttons-1440.png`, page.getByTestId('buttons-field'));
  const texts = [];
  for (const i of [0, 1]) texts.push((await page.getByTestId(`button-summary-${i}`).innerText()).replace(/\s+/g, ' ').trim());
  expect(/^Shop coffee → Shop page/.test(texts[0]), `summary 0: ${texts[0]}`);
  expect(/^Visit us → .+/.test(texts[1]), `summary 1: ${texts[1]}`);
  expect((await openRows(page, 'buttons-field')) === 0, 'a row is open before any was clicked');
  const remove = page.getByTestId('button-remove-0');
  const label = await remove.getAttribute('aria-label');
  expect(/^Remove button 1/.test(label ?? '') && (await remove.innerText()).trim() === '', `remove is not icon-only with a label: ${label}`);
  const [r, row, sum] = await Promise.all([rect(remove), rect(page.getByTestId('button-row-0')), rect(page.getByTestId('button-summary-0'))]);
  expect(r.w <= 32 && r.h <= 32, `remove is ${r.w}×${r.h}, not small`);
  expect(row.right - r.right <= 12, `remove is ${row.right - r.right}px from the row's right edge`);
  expect(Math.abs((r.y + r.h / 2) - (sum.y + sum.h / 2)) <= 2, 'remove is not level with its summary');
  return texts.join(' | ');
}

async function stepOpenOne(page) {
  await openItem(page.getByTestId('button-summary-0'));
  await openItem(page.getByTestId('button-summary-1'));
  expect((await openRows(page, 'buttons-field')) === 1, 'more than one row is open');
  expect((await page.getByTestId('button-row-1').getAttribute('data-open')) === 'true', 'row 2 is not the open one');
  await shoot(page, `${PREFIX}-buttons-open-1440.png`, page.getByTestId('buttons-field'));
  const [row, input, select] = await Promise.all([rect(page.getByTestId('button-row-1')), rect(page.getByTestId('button-label-1')), rect(page.getByTestId('button-link-1'))]);
  expect(Math.abs(input.w - select.w) <= 1 && input.w >= row.w * 0.85, `fields are not full width: ${input.w}, ${select.w} of ${row.w}`);
  const [a, b, add] = await Promise.all([rect(page.getByTestId('button-row-0')), rect(page.getByTestId('button-row-1')), rect(page.getByTestId('button-add'))]);
  expect(b.y - a.bottom >= 8, `rows are ${b.y - a.bottom}px apart`);
  expect(add.y - b.bottom >= 12, `"Add button" is ${add.y - b.bottom}px under the list`);
  return `row gap ${b.y - a.bottom}px, add gap ${add.y - b.bottom}px, fields ${input.w}px of ${row.w}px`;
}

async function stepAdd(page) {
  await page.getByTestId('button-add').click();
  await settled(page);
  expect((await page.getByTestId('button-row-2').getAttribute('data-open')) === 'true', 'the new button is not open');
  expect((await openRows(page, 'buttons-field')) === 1, 'adding left another row open');
  await undo(page);
  expect((await page.getByTestId('button-row-2').count()) === 0, 'one undo did not take the new button away');
  await openItem(page.getByTestId('button-summary-1'));
  await page.getByTestId('button-link-1').selectOption({ label: 'Web address (new tab)' });
  await page.getByTestId('button-address-1').fill('https://google.com/visit');
  await settled(page);
  await page.getByTestId('button-summary-1').click();
  const text = await page.getByTestId('button-to-1').innerText();
  expect(text.trim() === 'google.com ↗', `web address summary: ${text}`);
  await undo(page);
  await undo(page);
  return `new button opened; undo removed it; web address reads "${text.trim()}"`;
}

async function stepFooterLists(page) {
  await blockTab(page, 'site-footer', 'help-links');
  await shoot(page, `${PREFIX}-footer-lists-1440.png`, page.getByTestId('help-links').locator('xpath=ancestor::fieldset[1]'));
  const lists = [['help-links', 'help-link-summary'], ['social-list', 'social-link-summary']];
  const seen = [];
  for (const [list, summary] of lists) {
    const rows = page.getByTestId(summary);
    expect((await rows.count()) > 0, `${list} has no summary rows`);
    expect((await openRows(page, list)) === 0, `${list} starts with a row open`);
    await openItem(rows.nth(0));
    if ((await rows.count()) > 1) await openItem(rows.nth(1));
    expect((await openRows(page, list)) === 1, `${list}: more than one row open`);
    await rows.nth(Math.min(1, (await rows.count()) - 1)).click();
    seen.push(`${list}: ${(await rows.nth(0).innerText()).replace(/\s+/g, ' ').trim()}`);
  }
  return seen.join(' | ');
}

async function stepForm(page) {
  await openPage(page, 'Contact');
  await blockTab(page, 'contact-form', 'form-fields');
  await shoot(page, `${PREFIX}-form-1440.png`, page.getByTestId('form-fields'));
  const entries = page.getByTestId('form-entry-summary');
  expect((await entries.count()) > 1 && (await openRows(page, 'form-fields')) === 0, 'form questions are not closed summaries');
  await openItem(entries.nth(1));
  await shoot(page, `${PREFIX}-form-open-1440.png`, page.getByTestId('form-fields'));
  const text = (await entries.nth(1).innerText()).replace(/\s+/g, ' ').trim();
  await openPage(page, 'Home');
  return text;
}

/** Types the long label into button 1 (opening its row when rows exist). */
async function typeLong(page) {
  await openPage(page, 'Home');
  await blockTab(page, 'home-hero', 'buttons-field');
  const summary = page.getByTestId('button-summary-0');
  if (await summary.count()) await openItem(summary);
  await page.getByTestId('button-label-0').fill(LONG);
  await settled(page);
}

async function heroLaidOut(page, w) {
  await setWidth(page, w);
  const hero = boxOf(page, 'home-hero');
  await shoot(page, `${PREFIX}-long-label-${w}.png`, hero);
  if (/can.t be shown/i.test(await hero.innerText())) return `the hero is not shown at ${w}`;
  const label = (await hero.locator('.lc-button').first().innerText()).trim();
  return /^Join the coffee.*\.\.\.$/.test(label) ? undefined : `hero button at ${w}: "${label}"`;
}

async function stepLongLabel(page) {
  await typeLong(page);
  const wrong = [await heroLaidOut(page, 1280), await heroLaidOut(page, 390)].filter(Boolean);
  await setWidth(page, 1440);
  expect(wrong.length === 0, wrong.join('; '));
  const hint = await page.getByTestId('button-label-hint-0').innerText();
  expect(/too long/i.test(hint), `no hint at the field: ${hint}`);
  await page.getByTestId('button-summary-0').click();
  expect(/\bwarn\b/.test((await page.getByTestId('button-row-0').getAttribute('class')) ?? ''), 'the closed row shows no warning');
  await undo(page);
  return `shown as "Join the coffee..." at 1280 and 390; hint "${hint}"`;
}

/** The repeated-item editors (R51's scope) lie within the panel's visible width, and none scrolls sideways. */
async function overflow(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('[data-testid=right-panel]');
    if (!panel) return ['no right panel'];
    const edge = panel.getBoundingClientRect().right + 0.5;
    const roots = [...panel.querySelectorAll('[data-testid=buttons-field], [data-testid=help-list], [data-testid=social-list], [data-testid=form-fields]')];
    const out = [];
    for (const root of roots) {
      for (const el of [root, ...root.querySelectorAll('*')]) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > edge) out.push(`${root.dataset.testid} ${el.tagName.toLowerCase()}.${el.className} right ${Math.round(r.right)} > ${Math.round(edge)}`);
        if (el.scrollWidth > el.clientWidth + 1 && !['hidden', 'clip'].includes(getComputedStyle(el).overflowX)) out.push(`${root.dataset.testid} ${el.className} scrolls ${el.scrollWidth} > ${el.clientWidth}`);
      }
    }
    return roots.length ? out.slice(0, 5) : ['none of the item editors is shown'];
  });
}

async function checkPanels(page, label) {
  const found = [];
  const views = [['home-hero', 'buttons-field', 'Home'], ['site-footer', 'help-links', 'Home'], ['contact-form', 'form-fields', 'Contact']];
  for (const [id, testId, title] of views) {
    try {
      await openPage(page, title);
      await blockTab(page, id, testId);
      const first = page.locator('[data-testid=right-panel] .item-summary').first();
      if (await first.count()) await openItem(first);
    } catch (e) { throw new Error(`${label} ${id}: ${e.message}`); }
    found.push(...(await overflow(page)).map((o) => `${label} ${id}: ${o}`));
  }
  await openPage(page, 'Home');
  return found;
}

/** The page at 390 px wide, with the hero's buttons open in the panel. */
async function stepPhone(page) {
  await setWidth(page, 390);
  const found = await checkPanels(page, 'page 390');
  await blockTab(page, 'home-hero', 'buttons-field');
  const summary = page.getByTestId('button-summary-0');
  if (await summary.count()) await openItem(summary);
  await shoot(page, `${PREFIX}-buttons-390.png`);
  if (await summary.count()) await summary.click();
  await setWidth(page, 1440);
  return found;
}

async function stepThin(page) {
  await page.addStyleTag({ content: '[data-testid=right-panel]{width:260px!important;min-width:260px!important;max-width:260px!important;flex:0 0 260px!important}' });
  const width = (await rect(page.getByTestId('right-panel'))).w;
  expect(Math.abs(width - 260) <= 1, `the panel is ${width}px, not 260`);
  return checkPanels(page, '260 panel');
}

async function main() {
  const { results, step } = stepper();
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await page.goto(`${editor.url}?w=1440`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    await step('opening and closing rows saves nothing', () => stepBytes(page));
    await step('buttons are closed summaries with a small labelled remove at the right', () => stepSummaries(page));
    await step('one row open at a time, full-width fields, spaced rows, Add set apart', () => stepOpenOne(page));
    await step('Add opens the new button and is one undo step; a web address reads host ↗', () => stepAdd(page));
    await step('the footer\'s Help links and social links follow the same pattern', () => stepFooterLists(page));
    await step('a form\'s questions follow the same pattern', () => stepForm(page));
    await step(`"${LONG}" still lays the hero out at 1280 and 390, with a hint and a warning`, () => stepLongLabel(page));
    await step('nothing overflows sideways at page width 390 or in a 260 px panel', async () => {
      const found = [...(await stepPhone(page)), ...(await stepThin(page))];
      expect(found.length === 0, found.join('\n'));
      return 'buttons, footer lists and form fit';
    });
    await step('no page or console errors', async () => expect(errors.length === 0, errors.join('\n')));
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
