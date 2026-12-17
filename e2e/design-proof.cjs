/**
 * Design proof: annotated screenshots showing, from measured DOM boxes only, that the drawn page follows the design
 * of SPEC 3 to 7 for every heuristic, and two recordings (a 320 → 2560 px sweep, and an insert then delete that
 * returns the identical layout). The expected values come from design-proof/model.cjs, which recomputes them
 * from the SPEC formulas; it is first checked against docs/layout/data/presets.json.
 *
 *   node e2e/design-proof.cjs      (EDITOR_URL=… to use a running editor)
 *
 * Density shots repeat the sample page at tight and roomy spacing for every heuristic: margins, gutters, row gaps and
 * section gaps must measure as the density's values (SPEC 3.5).
 *
 * Relationship shots (design-proof/relations.cjs) add, per heuristic, how each box relates to its siblings, its
 * row, section and page, its parts, the rows around it and the type hierarchy.
 *
 * Output: docs/layout/e2e-screenshots/design-proof/ (PNGs, rel-*.jpg, findings.json, two .webm recordings).
 */
const { chromium } = require('playwright');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { startEditor, stepper, expect, openTab } = require('./editor-server.cjs');
const { designAt, floorsAt, presetDifferences, PRESET_KEYS, DENSITIES } = require('./design-proof/model.cjs');
const { setWidth, openPage, useHeuristic, setPanels, measureAndDraw, extent } = require('./design-proof/browser.cjs');
const { recordSweep, recordInsertDelete } = require('./design-proof/record.cjs');
const { relationShots } = require('./design-proof/relations.cjs');
const { selfTest } = require('./design-proof/selftest.cjs');

const OUT = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'design-proof');
const WIDTHS = [390, 820, 1023, 1315, 1920];
const PAGES = [
  { name: 'sample', testId: 'sample-page', blocks: 13, widths: WIDTHS },
  { name: 'website', testId: 'website-page', blocks: 12, widths: [390, 1315] },
];
const LABELS = {
  golden: 'Golden ratio φ', 'minor-third': 'Modular scale, minor third 6:5', 'major-third': 'Modular scale, major third 5:4',
  'perfect-fourth': 'Modular scale, perfect fourth 4:3', 'augmented-fourth': 'Modular scale, augmented fourth √2', 'perfect-fifth': 'Modular scale, perfect fifth 3:2',
};
const DENSITY_WIDTHS = [390, 820, 1315];
const SIDE = 380;
const VIEW_WIDTH = Math.max(...WIDTHS) + 64 + 2 * (SIDE + 60);

/** Draws, grows the window to hold the page and the notes, draws again, and saves the clip around both. */
async function shot(page, design, info, file) {
  const first = await measureAndDraw(page, design, info);
  const box = await extent(page);
  await page.setViewportSize({ width: VIEW_WIDTH, height: Math.ceil(Math.max(first.bottom, box.bottom) + 80) });
  const { m, bottom } = await measureAndDraw(page, design, info);
  const at = await extent(page);
  const clip = { x: at.left - SIDE, y: at.top - 8, width: at.right - at.left + 2 * SIDE + 60, height: Math.max(bottom, at.bottom) - at.top + 40 };
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => undefined))));
  await page.mouse.move(0, 0);
  await page.screenshot({ path: join(OUT, file), clip, animations: 'disabled', caret: 'hide' });
  return m;
}

async function heuristicShots(page, spec, key, info, findings, density = 'normal') {
  await setPanels(page, false);
  for (const w of spec.widths) {
    await setWidth(page, w);
    const file = `${spec.name}-${key}${density === 'normal' ? '' : `-${density}`}-${w}.png`;
    const m = await shot(page, designAt(key, w, density), info, file);
    findings.push({ file, page: spec.name, heuristic: key, density, width: w, verifier: info.verifier, blocks: `${m.boxes.length}/${m.blocks}`, passed: m.passed, failed: m.failed });
  }
  await setPanels(page, true);
}

async function screenshots(browser, url, findings) {
  const { context, page, errors } = await openTab(browser, `${url}/?sample=engine&all=1`, { width: VIEW_WIDTH, height: 1000 });
  try {
    for (const spec of PAGES) {
      await openPage(page, spec.testId, spec.blocks);
      for (const key of PRESET_KEYS) {
        const verifier = await useHeuristic(page, key, spec.blocks);
        await heuristicShots(page, spec, key, { heuristic: LABELS[key], verifier, presets: 'equal' }, findings);
      }
    }
    expect(errors.length === 0, errors.join('\n'));
  } finally {
    await context.close();
  }
}

/** The sample page at tight and roomy spacing, every heuristic; normal is the main set. */
async function densityShots(browser, url, findings) {
  const { context, page, errors } = await openTab(browser, `${url}/?sample=engine&all=1`, { width: VIEW_WIDTH, height: 1000 });
  const spec = { ...PAGES[0], widths: DENSITY_WIDTHS };
  try {
    await openPage(page, spec.testId, spec.blocks);
    for (const density of DENSITIES.filter((d) => d !== 'normal')) {
      for (const key of PRESET_KEYS) {
        const verifier = await useHeuristic(page, key, spec.blocks, density);
        await heuristicShots(page, spec, key, { heuristic: `${LABELS[key]}, ${density} spacing`, verifier, presets: 'equal' }, findings, density);
      }
    }
    expect(errors.length === 0, errors.join('\n'));
  } finally {
    await context.close();
  }
}

/** Measured spacing of the density shots: each gutter and gap differs from normal where SPEC 3.5 moves it, or sits at its floor. */
function densityMoves(findings) {
  const shots = findings.filter((f) => f.density !== 'normal');
  const moved = shots.filter((f) => {
    const t = designAt(f.heuristic, f.width, f.density).tier;
    const n = designAt(f.heuristic, f.width).tier;
    // A margin or section gap held at its inset floor (SPEC 3.8) counts as moved: the floor is the density's value.
    const floor = floorsAt(f.heuristic, f.width);
    const margin = t.margin !== n.margin || t.margin === floor.margin;
    const sectionGap = t.sectionGap !== n.sectionGap || t.sectionGap === floor.sectionGap;
    return t.rowGap !== n.rowGap && sectionGap && (t.columns === 8 || (t.gutter !== n.gutter && margin));
  });
  return { shots: shots.length, moved: moved.length };
}

function summary(findings) {
  const bad = findings.filter((f) => {
    const [drawn, blocks] = f.blocks.split('/');
    return f.failed.length > 0 || !/^0 violations/.test(f.verifier) || drawn !== blocks;
  });
  const checks = findings.reduce((s, f) => s + f.passed + f.failed.length, 0);
  return { bad, checks };
}

async function main() {
  console.log('Design proof: measured annotations against SPEC');
  mkdirSync(OUT, { recursive: true });
  const editor = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  const findings = [];
  const extra = {};
  try {
    await step('presets.json equals the SPEC 3.5 formulas for every heuristic and tier', async () => {
      const diff = presetDifferences();
      expect(diff.length === 0, diff.join('\n'));
      return `${PRESET_KEYS.length} presets × 3 tiers`;
    });
    await step('every heuristic: measured boxes match the design at 390, 820, 1023, 1315, 1920 px', async () => {
      await screenshots(browser, editor.url, findings);
      const { bad, checks } = summary(findings);
      expect(bad.length === 0, bad.map((f) => `${f.file}: ${f.verifier}; ${f.failed.slice(0, 3).join('; ')}`).join('\n'));
      return `${findings.length} screenshots, ${checks} measured checks, 0 failed, verifier 0 violations for all`;
    });
    await step('every heuristic at tight and roomy spacing: margins, gutters and gaps measure as the density values', async () => {
      const before = findings.length;
      await densityShots(browser, editor.url, findings);
      const shots = findings.slice(before);
      const { bad, checks } = summary(shots);
      expect(bad.length === 0, bad.map((f) => `${f.file}: ${f.verifier}; ${f.failed.slice(0, 3).join('; ')}`).join('\n'));
      const moves = densityMoves(shots);
      expect(moves.moved === moves.shots, `${moves.shots - moves.moved} density shots whose spacing equals normal`);
      return `${shots.length} screenshots (${PRESET_KEYS.length} heuristics × tight, roomy × ${DENSITY_WIDTHS.join(', ')} px), ${checks} measured checks, 0 failed, spacing moved in all`;
    });
    await step('relationships at 1315 px: every governed relationship holds; the rest are grey with a reason', async () => {
      extra.relations = await relationShots(browser, editor.url, OUT, LABELS);
      const fails = extra.relations.filter((r) => r.ruleFails.length > 0);
      expect(fails.length === 0, fails.map((r) => `${r.file}: ${r.ruleFails.slice(0, 3).join('; ')}`).join('\n'));
      const overviews = extra.relations.filter((r) => r.focus === 'overview');
      const sum = (k) => overviews.reduce((s, r) => s + r[k], 0);
      return `${extra.relations.length} shots, ${sum('rules')} governed relationships hold, ${sum('greys')} not governed (grey)`;
    });
    await step('negative proof: margins, row edges, type ladder, box relationships and spacing density turn red when perturbed', async () => {
      extra.selfTest = await selfTest(browser, editor.url);
      const red = extra.selfTest.filter((c) => !c.want);
      const margin = extra.selfTest.filter((c) => c.guard);
      const blind = (k) => margin.filter((c) => c.kind === k && c.guard.tol1 === c.held && c.guard.noRight === c.held).length;
      const rightOnly = margin.filter((c) => c.kind === 'right-only').length;
      const oldWrong = extra.selfTest.filter((c) => c.old !== undefined && c.old !== c.want).length;
      return `${extra.selfTest.length - red.length} unperturbed rules hold, ${red.length} perturbations red (${red.filter((c) => c.poolPasses).length} the old edge rule accepted; ${oldWrong} type or relationship cases the old rules got wrong); ${rightOnly} right-only margin cases pass a ±1 px or left-only check (${blind('lane-lost')} of ${margin.filter((c) => c.kind === 'lane-lost').length} lane-loss cases cannot tell)`;
    });
    await step('sweep 320 → 2560 px: arrangement changes only at ruler ticks, every width passes', async () => {
      extra.sweep = await recordSweep(browser, editor.url, OUT, LABELS.golden);
      expect(extra.sweep.failures.length === 0, extra.sweep.failures.slice(0, 5).join('\n'));
      return `${extra.sweep.widths} widths, ${extra.sweep.changes} arrangement changes, all at ticks`;
    });
    await step('insert then delete: identical layout hash and identical measured boxes', async () => {
      extra.edit = await recordInsertDelete(browser, editor.url, OUT, LABELS.golden);
      expect(extra.edit.before === extra.edit.after && extra.edit.before !== extra.edit.inserted, JSON.stringify(extra.edit));
      return `layout ${extra.edit.before} → ${extra.edit.inserted} → ${extra.edit.after}`;
    });
  } finally {
    writeFileSync(join(OUT, 'findings.json'), `${JSON.stringify({ shots: findings, ...extra }, null, 1)}\n`);
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length ? `${failed.length} of ${results.length} steps failed` : `all ${results.length} steps passed`);
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
