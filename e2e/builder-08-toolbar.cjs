/**
 * The toolbar above the canvas fits its row at every common window width (backlog: it ran past the window at 820 px;
 * docs/editor/sidebars.md). On the starter, at window widths 768, 820, 1024, 1280 and 1440 with the default sidebars,
 * and at 1024 with both sidebars at their widest:
 *   1. nothing in the toolbar runs past its edges and the page does not scroll sideways;
 *   2. Undo, Redo, the side-panel toggle, Preview and Download are each inside the window and answer a click where
 *      they are drawn (Preview opens, Download is a button with its name);
 *   3. as the row narrows, the width ruler goes first (the width field stays), then the Preview and Download labels
 *      (the buttons keep their icons and accessible names), then the zoom steps (the zoom reset and Fit stay).
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-08-final/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, useShots, shoot } = require('./editor-server.cjs');

useShots('builder-08-final');

const WIDTHS = [768, 820, 1024, 1280, 1440];
const MUST_SHOW = ['undo', 'redo', 'toggle-right', 'preview', 'download', 'zoom', 'fit', 'width-input', 'device-phone', 'device-desktop'];

/** What runs past the toolbar or the window, and which controls are drawn. */
const toolbarState = (page) => page.evaluate((must) => {
  const bar = document.querySelector('.toolbar');
  const edge = bar.getBoundingClientRect();
  const past = [];
  for (const el of bar.querySelectorAll('*')) {
    const b = el.getBoundingClientRect();
    if (b.width === 0 || b.height === 0) continue;
    if (b.right > edge.right + 0.5 || b.left < edge.left - 0.5) past.push(`${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''} ${Math.round(b.left)}–${Math.round(b.right)}`);
  }
  const shown = (sel) => { const el = document.querySelector(sel); return !!el && el.getBoundingClientRect().width > 0; };
  const hidden = must.filter((id) => !shown(`[data-testid=${id}]`));
  const outside = must.filter((id) => {
    const b = document.querySelector(`[data-testid=${id}]`)?.getBoundingClientRect();
    return b && (b.right > innerWidth + 0.5 || b.left < -0.5);
  });
  const label = (id) => { const l = document.querySelector(`[data-testid=${id}] .btn-label`); return !!l && l.getBoundingClientRect().width > 0; };
  return {
    bar: Math.round(edge.width), past, hidden, outside,
    sideways: document.documentElement.scrollWidth > innerWidth || bar.scrollWidth > bar.clientWidth + 1,
    ruler: shown('.toolbar .ruler'), labels: label('preview') && label('download'), steps: shown('[data-testid=zoom-in]') && shown('[data-testid=zoom-out]'),
    names: ['preview', 'download'].map((id) => document.querySelector(`[data-testid=${id}]`)?.getAttribute('aria-label')),
  };
}, MUST_SHOW);

/** Whether a click at the centre of the control lands on it (it is not covered or clipped). */
const hit = (page, id) => page.evaluate((testId) => {
  const el = document.querySelector(`[data-testid=${testId}]`);
  const b = el.getBoundingClientRect();
  const at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  return !!at && el.contains(at);
}, id);

async function main() {
  const { url, stop } = await startEditor();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  const seen = {};
  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);

    for (const w of WIDTHS) {
      await step(`at ${w} px the toolbar fits: nothing past its edges, every control inside the window and clickable`, async () => {
        await page.setViewportSize({ width: w, height: 900 });
        await settled(page);
        const s = await toolbarState(page);
        seen[w] = s;
        expect(s.past.length === 0, `${s.past.length} past a ${s.bar} px toolbar: ${s.past.slice(0, 4).join('; ')}`);
        expect(!s.sideways, 'the page or the toolbar scrolls sideways');
        expect(s.hidden.length === 0 && s.outside.length === 0, `hidden ${s.hidden.join(', ')}; outside ${s.outside.join(', ')}`);
        expect(s.names[0] === 'Preview' && s.names[1] === 'Download', `names ${s.names.join(', ')}`);
        for (const id of ['undo', 'toggle-right', 'preview', 'download']) expect(await hit(page, id), `${id} is covered or clipped`);
        if (w === 820) await shoot(page, 'toolbar-820.png', undefined, { x: 0, y: 0, width: 820, height: 120 });
        if (w === 1440) await shoot(page, 'toolbar-1440.png', undefined, { x: 0, y: 0, width: 1440, height: 120 });
        return `${s.bar} px row; ruler ${s.ruler ? 'shown' : 'hidden'}, labels ${s.labels ? 'shown' : 'icons only'}, zoom steps ${s.steps ? 'shown' : 'hidden'}`;
      });
    }

    await step('the row gives way in order: the ruler first, then the button labels, then the zoom steps', async () => {
      const order = WIDTHS.map((w) => seen[w]).filter(Boolean).sort((a, b) => a.bar - b.bar);
      for (let i = 1; i < order.length; i++) {
        const [a, b] = [order[i - 1], order[i]];
        expect(!a.ruler || b.ruler, `the ruler shows at ${a.bar} but not at ${b.bar}`);
        expect(!a.labels || b.labels, `labels show at ${a.bar} but not at ${b.bar}`);
        expect(!a.steps || b.steps, `zoom steps show at ${a.bar} but not at ${b.bar}`);
        expect(!a.ruler || a.labels, `at ${a.bar} the ruler shows without the labels`);
        expect(!a.labels || a.steps, `at ${a.bar} the labels show without the zoom steps`);
      }
      const wide = seen[1440];
      expect(wide && wide.ruler && wide.labels && wide.steps, 'at 1440 everything should show');
    });

    await step('at 1024 with both sidebars at their widest the toolbar still fits', async () => {
      await page.setViewportSize({ width: 1024, height: 900 });
      for (const side of ['left', 'right']) {
        await page.getByTestId(`resize-${side}`).focus();
        await page.keyboard.press('End');
      }
      await settled(page);
      const s = await toolbarState(page);
      expect(s.past.length === 0 && !s.sideways, `${s.past.length} past a ${s.bar} px toolbar: ${s.past.slice(0, 3).join('; ')}`);
      expect(s.hidden.length === 0 && s.outside.length === 0, `hidden ${s.hidden.join(', ')}; outside ${s.outside.join(', ')}`);
      for (const side of ['left', 'right']) {
        await page.getByTestId(`resize-${side}`).focus();
        await page.keyboard.press('Home');
      }
      return `${s.bar} px row`;
    });

    await step('Preview opens from the narrow toolbar at 820', async () => {
      await page.setViewportSize({ width: 820, height: 900 });
      await settled(page);
      await page.getByTestId('preview').click();
      await page.getByTestId('preview-frame').waitFor({ timeout: 15_000 });
      await shoot(page, 'toolbar-820-preview.png');
      await page.keyboard.press('Escape');
    });

    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.slice(0, 3).join(' | '));
    });
  } finally {
    await browser.close();
    await stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
