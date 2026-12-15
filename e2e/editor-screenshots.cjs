/**
 * Screenshots of the layout editor for docs/layout/screenshots/: the sample page at a phone width and at a
 * desktop width, the same page under a modular heuristic, and a 1,000-block random page.
 *
 *   node e2e/editor-screenshots.cjs
 *
 * Starts the editor (see e2e/editor-server.cjs) unless one is running.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { startEditor, settled, tools, panelTab } = require('./editor-server.cjs');

const OUT = join(__dirname, '..', 'docs', 'layout', 'screenshots');

async function main() {
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
    await page.goto(`${editor.url}/?sample=engine&w=1440`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    const shot = async (name, w) => {
      await page.goto(`${editor.url}/?sample=engine&w=${w}`, { waitUntil: 'load' });
      await settled(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(OUT, name) });
      console.log(`  ${name}`);
    };
    await shot('editor-desktop-1440.png', 1440);
    await page.setViewportSize({ width: 1100, height: 1000 });
    await shot('editor-phone-390.png', 390);
    await page.setViewportSize({ width: 1600, height: 1000 });
    await panelTab(page, 'style');
    await page.getByTestId('proportion-perfect-fourth').click();
    await settled(page);
    await shot('editor-desktop-1440-modular.png', 1440);
    await tools(page);
    await page.getByLabel('Random page size').selectOption('1000');
    await page.getByTestId('random-page').click();
    await page.waitForFunction(() => /(?<!\d)1000 of 1000 blocks laid out/.test(document.querySelector('[data-testid=status]')?.textContent ?? ''), null, { timeout: 60_000 });
    await shot('editor-random-1000-1280.png', 1280);
  } finally {
    await browser.close();
    await editor.stop();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
