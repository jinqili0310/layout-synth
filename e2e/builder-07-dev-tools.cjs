/**
 * The engine and test tools are for developers, not merchants (R52, docs/editor/README.md "Developer mode"). Checks:
 *   1. The default editor's top-bar menu is "More" with only Device preset and Delete page: no Sample page, Website
 *      sample, Random page, Box outlines or Verify.
 *   2. `?dev=1` turns it into "Tools" with every engine and test tool, and Verify answers 0 violations.
 *   3. Developer mode is kept across a reload without the parameter.
 *   4. `?dev=0` turns it off; so does "Leave developer mode", which also takes the box outlines off the page.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-dev-tools/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots } = require('./editor-server.cjs');

useShots('builder-07-dev-tools');
const DEV_TOOLS = ['sample-page', 'website-page', 'random-page', 'outlines', 'verify', 'verify-result'];
const MERCHANT_TOOLS = ['device', 'delete-page'];
/** The top bar's right end with the open menu under it. */
const MENU_CLIP = { x: 1040, y: 0, width: 400, height: 560 };

async function openMenu(page) {
  const button = page.getByTestId('tools');
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await page.getByTestId('tools-menu').waitFor();
}

async function closeMenu(page) {
  const button = page.getByTestId('tools');
  if ((await button.getAttribute('aria-expanded')) === 'true') await button.click();
}

/** The menu's label and which tools it holds, by test id. */
async function menu(page) {
  await openMenu(page);
  const label = (await page.getByTestId('tools').innerText()).trim();
  const has = async (id) => (await page.getByTestId(id).count()) > 0;
  const dev = [];
  for (const id of DEV_TOOLS) if (await has(id)) dev.push(id);
  const merchant = [];
  for (const id of MERCHANT_TOOLS) if (await has(id)) merchant.push(id);
  const randomSize = (await page.getByLabel('Random page size').count()) > 0;
  return { label, dev, merchant, randomSize };
}

async function load(page, url, query) {
  await page.goto(`${url}/?w=1440${query}`, { waitUntil: 'load' });
  await settled(page);
}

async function expectMerchant(page, what) {
  const m = await menu(page);
  expect(m.dev.length === 0 && !m.randomSize, `${what}: the menu shows developer tools: ${m.dev.join(', ')}${m.randomSize ? ', Random page size' : ''}`);
  expect(m.merchant.length === MERCHANT_TOOLS.length, `${what}: the menu lacks ${MERCHANT_TOOLS.filter((id) => !m.merchant.includes(id)).join(', ')}`);
  expect(m.label === 'More', `${what}: the menu is labelled "${m.label}"`);
  return m;
}

async function expectDev(page, what) {
  const m = await menu(page);
  expect(m.dev.length === DEV_TOOLS.length && m.randomSize, `${what}: the menu lacks ${DEV_TOOLS.filter((id) => !m.dev.includes(id)).join(', ')}`);
  expect(m.label === 'Tools', `${what}: the menu is labelled "${m.label}"`);
  return m;
}

async function stepDefault(page, url) {
  await load(page, url, '');
  const m = await expectMerchant(page, 'default');
  await shoot(page, 'merchant-menu-1440.png', undefined, MENU_CLIP);
  await closeMenu(page);
  return `"${m.label}": ${m.merchant.join(', ')}`;
}

async function stepDev(page, url) {
  await load(page, url, '&dev=1');
  const m = await expectDev(page, '?dev=1');
  await page.getByTestId('verify').click();
  await page.waitForFunction(() => /Verified|violation|error/.test(document.querySelector('[data-testid=verify-result]')?.textContent ?? ''), null, { timeout: 60_000 });
  const result = await page.getByTestId('verify-result').innerText();
  expect(/^Verified: 0 violations/.test(result), `verify: ${result}`);
  await shoot(page, 'dev-menu-1440.png', undefined, MENU_CLIP);
  await closeMenu(page);
  return `"${m.label}": ${m.dev.join(', ')}; ${result}`;
}

async function stepKept(page, url) {
  await load(page, url, '');
  await expectDev(page, 'reload without ?dev');
  await closeMenu(page);
  return 'still on';
}

async function stepOff(page, url) {
  await load(page, url, '&dev=0');
  await expectMerchant(page, '?dev=0');
  await closeMenu(page);
  await load(page, url, '&dev=1');
  await openMenu(page);
  await page.getByTestId('outlines').check();
  expect((await page.locator('[data-testid=page].lp-outlines').count()) === 1, 'Box outlines did not draw');
  await page.getByTestId('dev-off').click();
  await expectMerchant(page, 'Leave developer mode');
  await closeMenu(page);
  expect((await page.locator('[data-testid=page].lp-outlines').count()) === 0, 'the box outlines stayed on after leaving developer mode');
  const flag = await page.evaluate(() => localStorage.getItem('layout-editor:dev'));
  expect(flag === null, `developer mode is still stored: ${flag}`);
  await load(page, url, '');
  await expectMerchant(page, 'reload after leaving');
  await closeMenu(page);
  return '?dev=0 and Leave developer mode both turn it off';
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  try {
    await step('the default menu has no Sample page, Website sample, Random page, Box outlines or Verify', () => stepDefault(page, server.url));
    await step('?dev=1 shows every engine and test tool, and Verify answers', () => stepDev(page, server.url));
    await step('developer mode is kept across a reload', () => stepKept(page, server.url));
    await step('?dev=0 and Leave developer mode turn it off', () => stepOff(page, server.url));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
      return 'none';
    });
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
