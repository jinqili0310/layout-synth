/**
 * Layout synthesizer, session 2: the minimum-cost row search at one width, end to end (docs/layout/COST.md).
 *
 *   node e2e/layout-02-search.cjs        (yarn layout:e2e runs it after the verifier e2e)
 *
 * Solves the mixed sample page with the real solver (layoutAt, through scripts/layout/e2e/solve-cases.ts) at
 * phone, tablet and desktop widths for the golden ratio and modular scales, then checks each layout/2 with
 * the real verifier CLI. A one-width layout covers its width alone, so the CLI must report coverage at the
 * other widths (coverage.width, and coverage.blocks for layout/2 row instances) and nothing else, and no
 * violation at the solved width (as packages/layout/test/verify.test.ts does). Also checks that the
 * search is deterministic, packs boxes side by side where the width allows, and refuses bad input with a
 * typed error. Screenshots go to docs/layout/e2e-screenshots/02/.
 */
const { join } = require('node:path');
const { tsx, verifyCli, scratch, readJson, stepper, expect, openViewer } = require('./layout/harness.cjs');

const NAMES = { golden: 'golden ratio', 'major-third': 'major third (1.25)', 'perfect-fifth': 'perfect fifth (1.5)' };
const REFUSALS = { 'a width below 320 px': 'layout.invalid-width', 'a width above 2560 px': 'layout.invalid-width', 'a page with a duplicate block id': 'layout.invalid-page' };

/** Runs the CLI and returns the report restricted to the solved width, failing on anything else. */
function verifyAtWidth(dir, c) {
  const page = join(dir, c.slug, 'page.json');
  const layout = join(dir, c.slug, 'layout.json');
  const run = verifyCli([page, layout, '--json', '--max', '100000']);
  expect(run.code === 1, `exit ${run.code}, expected 1 (coverage outside ${c.width}):\n${run.out}${run.err}`);
  const report = JSON.parse(run.out);
  const outside = Object.keys(report.counts).filter((code) => !code.startsWith('coverage.'));
  expect(outside.length === 0, `counts ${JSON.stringify(report.counts)}`);
  const here = report.violations.filter((v) => v.from <= c.width && c.width <= v.to);
  expect(here.length === 0, `violations at ${c.width}: ${JSON.stringify(here.slice(0, 3))}`);
  return { ok: true, violations: [], counts: {} };
}

async function checkCase(viewer, dir, c) {
  expect(c.deterministic, 'a second solve gave different bytes');
  if (c.width >= 768) expect(c.widestRow >= 2, `no row holds two boxes at ${c.width} px`);
  const report = verifyAtWidth(dir, c);
  const drawn = await viewer.shoot(`${c.slug}.png`, {
    title: `Solved at ${c.width} px, ${NAMES[c.heuristic]}`, page: readJson(join(dir, c.slug, 'page.json')),
    layout: readJson(join(dir, c.slug, 'layout.json')), width: c.width, report, maxPx: 720, maxHeight: 1600,
    okText: `verifier: ok at ${c.width} px (the only width this one-width layout covers)`,
  });
  expect(!drawn.problem && drawn.boxes.length === c.blocks, `drew ${drawn.boxes.length} of ${c.blocks} ${drawn.problem ?? ''}`);
  return `${c.rows} rows for ${c.blocks} blocks, up to ${c.widestRow} per row, ${drawn.height} px tall`;
}

async function main() {
  const dir = scratch('search');
  const { step, finish } = stepper();
  console.log('Layout row-break search e2e (session 2)');
  const made = tsx('scripts/layout/e2e/solve-cases.ts', [dir]);
  if (made.code !== 0) throw new Error(`solve-cases failed:\n${made.err}`);
  const { cases, refusals } = readJson(join(dir, 'cases.json'));
  const viewer = await openViewer('02');
  try {
    for (const c of cases) {
      await step(`${NAMES[c.heuristic]} at ${c.width} px verifies clean at its width (${c.slug}.png)`, () => checkCase(viewer, dir, c));
    }
    for (const r of refusals) {
      await step(`the solver refuses ${r.name} with ${REFUSALS[r.name]}`, () => {
        expect(r.code === REFUSALS[r.name], `got ${r.code}`);
        return r.issues.join(', ') || r.code;
      });
    }
    await step('the viewer had no page or console errors', () => expect(viewer.errors.length === 0, viewer.errors.join('\n')));
  } finally {
    await viewer.close();
  }
  finish();
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
