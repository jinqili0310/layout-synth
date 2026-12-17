/**
 * Footer branding and social links (R45, docs/editor/site.md "Footer"), on the starter at 1440, 820 and 390 px:
 *   1. A fresh starter's footer has the brand mark, the tagline and its two example social icons (Instagram, Email).
 *   2. In the footer's Block tab: a TikTok handle is added (its icon is drawn; one undo step), a bad email is
 *      flagged, and the tagline is edited.
 *   3. Each arrangement (columns, centred, row) is picked from its preview; the page verifies with 0 violations and
 *      nothing in the footer overflows it or overlaps; picking is one undo step and a reload keeps it.
 *   4. In Preview the icons are links: profile URLs open in a new tab, Email is a mailto: link.
 * Then the arrangements verify at 320 and 2560 px, and a browser with the starter-4 footer gets the branding once,
 * as one undo step, while an edited footer is left alone. No page or console error is allowed. Screenshots go to
 * docs/layout/e2e-screenshots/builder-07-surfaces/ (FOOTER_SHOTS=before names them "before", for a run on the old site).
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock, boxOf, verifyNow, openItem } = require('./editor-server.cjs');

useShots('builder-07-surfaces');
const PREFIX = process.env.FOOTER_SHOTS === 'before' ? 'before' : 'after';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const ARRANGEMENTS = ['columns', 'centred', 'row'];
const OLD_FOOTER = { text: '14 Mill Lane, Bridgeford. Open every day from 7 to 5.', help: [{ page: 'faq' }, { page: 'shipping' }, { page: 'contact', label: 'Contact us' }], note: '\u00A9 2026 Fernwood Coffee' };

async function fresh(browser, url, w, before) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(`${url}/?w=${w}&all=1`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  if (before) await page.evaluate(before);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  return { context, page, errors };
}

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

async function footerBlock(page) {
  await selectBlock(page, 'site-footer');
  await panelTab(page, 'block');
}

const icons = (page) => boxOf(page, 'site-footer').locator('.lc-social').evaluateAll((els) => els.map((el) => /lc-social-(\w+)/.exec(el.className)?.[1]));

/** What overflows the footer box or overlaps another mark in it. */
function footerOverflow() {
  const box = document.querySelector('[data-testid=page] .lp-box[data-block="site-footer"]');
  if (!box) return ['no footer'];
  const outer = box.getBoundingClientRect();
  const marks = [...box.querySelectorAll('.lc-chip, .lc-social, .lc-mark, .lc-line')].map((el) => ({ cls: el.className, r: el.getBoundingClientRect(), wide: el.scrollWidth > el.clientWidth + 1 }));
  const out = [];
  for (const m of marks) {
    if (m.r.left < outer.left - 1 || m.r.right > outer.right + 1 || m.r.top < outer.top - 1 || m.r.bottom > outer.bottom + 1) out.push(`${m.cls} outside`);
    if (m.wide && !m.cls.includes('lc-line')) out.push(`${m.cls} clipped`);
  }
  const chips = marks.filter((m) => !m.cls.includes('lc-line') && m.r.width > 0);
  chips.forEach((a, i) => chips.slice(i + 1).forEach((b) => {
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 1 && y > 1 && !(a.cls.includes('lc-mark') && b.cls.includes('lc-brand'))) out.push(`${a.cls} overlaps ${b.cls}`);
  }));
  return out;
}

async function stepDefault(page, w) {
  await shoot(page, `${PREFIX}-brand-${w}.png`, boxOf(page, 'site-footer'));
  const found = await icons(page);
  const text = await boxOf(page, 'site-footer').innerText();
  expect(JSON.stringify(found) === '["instagram","email"]', `icons ${JSON.stringify(found)}`);
  expect((await boxOf(page, 'site-footer').locator('.lc-mark').count()) === 1, 'no brand mark');
  expect(text.includes('Small-batch coffee, roasted by the mill'), 'no tagline');
  expect(text.includes(`\u00A9 ${new Date().getFullYear()} Fernwood Coffee`), 'no © year line');
  return `mark, tagline and ${found.join(', ')}`;
}

async function stepEdit(page) {
  await footerBlock(page);
  await page.getByTestId('social-add').selectOption('tiktok');
  await page.getByTestId('social-link-value').fill('@fernwood');
  await settled(page);
  expect(JSON.stringify(await icons(page)) === '["instagram","email","tiktok"]', `icons ${JSON.stringify(await icons(page))}`);
  await press(page, false);
  expect((await icons(page)).length === 2, 'undo left the TikTok icon');
  await press(page, true);
  expect((await icons(page)).length === 3, 'redo lost the TikTok icon');
  await footerBlock(page);
  await openItem(page.locator('[data-testid=social-link][data-kind=email] [data-testid=social-link-summary]'));
  await page.getByTestId('social-link-value').fill('hello@nowhere');
  await settled(page);
  expect(await page.getByTestId('social-link-warn').isVisible(), 'a bad email is not flagged');
  expect(JSON.stringify(await icons(page)) === '["instagram","tiktok"]', 'a bad email is still drawn');
  await page.getByTestId('social-link-value').fill('hello@fernwood.example');
  await page.getByTestId('site-footer-tagline').fill('Roasted by the mill since 1921');
  await settled(page);
  expect((await boxOf(page, 'site-footer').innerText()).includes('Roasted by the mill since 1921'), 'tagline not shown');
  return 'TikTok added (undo, redo), bad email flagged, tagline edited';
}

async function pick(page, arrangement) {
  await footerBlock(page);
  await page.locator(`[data-testid=footer-style][data-arrangement=${arrangement}]`).click();
  await settled(page);
  expect((await page.locator(`[data-testid=footer-style][data-arrangement=${arrangement}]`).getAttribute('aria-checked')) === 'true', `${arrangement} not marked`);
}

async function stepArrangements(page, w, shots) {
  const notes = [];
  for (const arrangement of ARRANGEMENTS) {
    await pick(page, arrangement);
    if (shots) await shoot(page, `${PREFIX}-footer-${arrangement}-${w}.png`, boxOf(page, 'site-footer'));
    const verified = await verifyNow(page);
    expect(/Verified: 0 violations/.test(verified), `${arrangement}: ${verified}`);
    const overflow = await page.evaluate(footerOverflow);
    expect(overflow.length === 0, `${arrangement}: ${overflow.join('; ')}`);
    notes.push(`${arrangement} ${Math.round((await boxOf(page, 'site-footer').boundingBox())?.height ?? 0)} px`);
  }
  return notes.join(', ');
}

async function stepUndoReload(page) {
  await press(page, false);
  await footerBlock(page);
  const back = await page.locator('[data-testid=footer-style][aria-checked=true]').getAttribute('data-arrangement');
  expect(back === 'centred', `undo gave ${back}`);
  await press(page, true);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  await footerBlock(page);
  const kept = await page.locator('[data-testid=footer-style][aria-checked=true]').getAttribute('data-arrangement');
  expect(kept === 'row', `reload gave ${kept}`);
  expect((await icons(page)).length === 3, 'reload lost a social link');
  if (process.env.FOOTER_SHOTS !== 'before') await shoot(page, `${PREFIX}-footer-panel.png`, page.getByTestId('footer-styles'));
  return 'undo back to centred, reload keeps row and 3 icons';
}

async function stepPreview(page) {
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  const anchors = await frame.locator('[data-block=site-footer] a.lc-social').evaluateAll((els) => els.map((a) => [a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('aria-label')]));
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-frame').waitFor({ state: 'detached' });
  const want = [
    ['https://www.instagram.com/fernwoodcoffee', '_blank', 'Instagram'],
    ['mailto:hello@fernwood.example', null, 'Email'],
    ['https://www.tiktok.com/@fernwood', '_blank', 'TikTok'],
  ];
  expect(JSON.stringify(anchors) === JSON.stringify(want), `anchors ${JSON.stringify(anchors)}`);
  return anchors.map((a) => a[0]).join(', ');
}

async function stepWidths(browser, url) {
  const notes = [];
  for (const w of [320, 2560]) {
    const { context, page, errors } = await fresh(browser, url, w);
    notes.push(`${w}: ${await stepArrangements(page, w, false)}`);
    expect(errors.length === 0, errors.join('\n'));
    await context.close();
  }
  return notes.join(' | ');
}

async function stepStarter4(browser, url) {
  const notes = [];
  for (const [name, footer] of [['unedited', OLD_FOOTER], ['edited', { ...OLD_FOOTER, text: 'Our own address' }]]) {
    const { context, page, errors } = await fresh(browser, url, 1440);
    await page.evaluate((f) => {
      const site = JSON.parse(localStorage.getItem('layout-editor:site') ?? '{}');
      localStorage.setItem('layout-editor:site', JSON.stringify({ ...site, footer: f }));
      localStorage.setItem('layout-editor:starter', '4');
    }, footer);
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:site') ?? '{}').footer);
    if (name === 'unedited') {
      expect(stored.tagline === 'Small-batch coffee, roasted by the mill' && stored.social?.length === 2 && stored.mark === true, `branded ${JSON.stringify(stored)}`);
      await press(page, false);
      const undone = await page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:site') ?? '{}').footer);
      expect(JSON.stringify(undone) === JSON.stringify(footer), `undo gave ${JSON.stringify(undone)}`);
    } else expect(JSON.stringify(stored) === JSON.stringify(footer), `edited footer changed: ${JSON.stringify(stored)}`);
    expect(errors.length === 0, errors.join('\n'));
    notes.push(`${name}: ${name === 'unedited' ? 'branded, undo restores it' : 'left alone'}`);
    await context.close();
  }
  return notes.join('; ');
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    for (const w of [1440, 820, 390]) {
      const { context, page, errors } = await fresh(browser, server.url, w);
      await step(`${w}: the starter footer has its branding`, () => stepDefault(page, w));
      await step(`${w}: social links and tagline edited in the Block tab`, () => stepEdit(page));
      await step(`${w}: each arrangement verifies, nothing overflows`, () => stepArrangements(page, w, w !== 820));
      if (w !== 820) {
        await step(`${w}: undo and reload keep the arrangement`, () => stepUndoReload(page));
        await step(`${w}: social icons are links in Preview`, () => stepPreview(page));
      }
      await step(`${w}: no page or console errors`, async () => { expect(errors.length === 0, errors.join('\n')); return 'clean'; });
      await context.close();
    }
    await step('the arrangements verify at 320 and 2560 px', () => stepWidths(browser, server.url));
    await step('a starter-4 footer gets the branding once, an edited one does not', () => stepStarter4(browser, server.url));
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-07-footer-brand: all ${results.length} steps passed` : `builder-07-footer-brand: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
