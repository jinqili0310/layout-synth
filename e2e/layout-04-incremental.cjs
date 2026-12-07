/**
 * Layout synthesizer, session 4: incremental edits and the fuzzer, end to end (docs/layout/COST.md 6).
 *
 *   node e2e/layout-04-incremental.cjs        (yarn layout:e2e runs it after the earlier layers)
 *
 * Edits the mixed sample page through the real solver's incremental API (createSolver; through
 * scripts/layout/e2e/edit-cases.ts): insert an image, delete it again, move a block and update a block's
 * text. Every layout/2 must pass the real verifier CLI at every width, equal a full solve of the edited
 * page byte for byte, and equal the previous rows with the edit's diff applied. The insert-then-delete must
 * return the original bytes, also on a 1,000-block page. Then a short seeded `yarn layout:fuzz` run must
 * report zero violations and zero failed edits. Screenshots go to docs/layout/e2e-screenshots/04/.
 */
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { ROOT, tsx, verifyCli, scratch, readJson, stepper, expect, openViewer } = require('./layout/harness.cjs');

const WIDTH = 1024;
const FUZZ = ['--seed', '2026', '--pages', '6', '--max-blocks', '300'];

function files(dir, step) {
  return { page: join(dir, step, 'page.json'), layout: join(dir, step, 'layout.json') };
}

function verifyClean(dir, step) {
  const f = files(dir, step);
  const run = verifyCli([f.page, f.layout]);
  expect(run.code === 0 && run.out === 'ok: no violations\n', `${step}: exit ${run.code}: ${run.out.slice(0, 600)}${run.err}`);
}

async function draw(viewer, dir, step, file, title, extra) {
  const f = files(dir, step);
  const page = readJson(f.page);
  const drawn = await viewer.shoot(file, {
    title, page, layout: readJson(f.layout), width: extra.width || WIDTH, report: { ok: true, violations: [] },
    maxPx: 720, maxHeight: 1600, highlightTone: 'edit', ...extra,
  });
  expect(!drawn.problem && drawn.boxes.length === page.blocks.length, `drew ${drawn.boxes.length} of ${page.blocks.length} ${drawn.problem ?? ''}`);
  expect(drawn.missingHighlights.length === 0, `highlighted block not drawn: ${drawn.missingHighlights}`);
  return drawn;
}

function checkEdit(dir, c) {
  verifyClean(dir, c.step);
  expect(c.equalsFullSolve, `${c.edit}: differs from a full solve of the edited page`);
  expect(c.diffApplies, `${c.edit}: the diff applied to the previous rows does not give the new rows`);
  return `diff replaced ${c.replaced} row instances with ${c.inserted} (${c.rows} now)`;
}

async function editSteps(step, viewer, dir, cases) {
  for (const c of cases) {
    await step(`${c.edit}: verifier ok, equals a full solve, diff applies (${c.step}-${WIDTH}.png)`, async () => {
      const summary = checkEdit(dir, c);
      const highlights = c.step === 'deleted' ? [] : [{ block: c.block, code: c.step }];
      await draw(viewer, dir, c.step, `${c.step}-${WIDTH}.png`, `After: ${c.edit}`, { highlights, note: summary });
      return `${c.ms} ms, ${summary}`;
    });
  }
}

function runFuzz(out) {
  const run = spawnSync('yarn', ['layout:fuzz', ...FUZZ, '--out', out], { cwd: ROOT, encoding: 'utf8' });
  expect(run.status === 0, `exit ${run.status}:\n${run.stderr.slice(-800)}`);
  const report = readFileSync(out, 'utf8');
  expect(report.includes('| **Violations** | **0** |'), 'the report does not show zero violations');
  const identity = report.match(/\*\*Edit-and-undo identity failures\*\* \| \*\*0\*\* of (\d+)/);
  const full = report.match(/\*\*Edits unequal to a full solve\*\* \| \*\*0\*\* of (\d+)/);
  expect(identity && full, 'the report does not show zero failed edits');
  const widths = report.match(/(\d+) in all \|/);
  return `0 violations over ${widths ? widths[1] : '?'} page-widths; 0 of ${identity[1]} edit-and-undo failures; 0 of ${full[1]} edits unequal to a full solve`;
}

async function main() {
  const dir = scratch('incremental');
  const { step, finish } = stepper();
  console.log('Layout incremental edits e2e (session 4)');
  const made = tsx('scripts/layout/e2e/edit-cases.ts', [dir]);
  if (made.code !== 0) throw new Error(`edit-cases failed:\n${made.err}`);
  const { cases, baseIsFullSolve, big } = readJson(join(dir, 'cases.json'));
  const viewer = await openViewer('04');
  try {
    await step(`the sample page before any edit: verifier ok, equals solve() (before-${WIDTH}.png)`, async () => {
      verifyClean(dir, 'before');
      expect(baseIsFullSolve, 'createSolver(page).layout() differs from solve(page)');
      await draw(viewer, dir, 'before', `before-${WIDTH}.png`, 'Before: the mixed sample page', {});
      return 'ok';
    });
    await editSteps(step, viewer, dir, cases);
    await step('insert then delete returns the original layout byte for byte', () => {
      const before = readFileSync(files(dir, 'before').layout);
      const after = readFileSync(files(dir, 'deleted').layout);
      expect(before.equals(after), `${before.length} bytes before, ${after.length} after`);
      return `${before.length} identical bytes`;
    });
    await step('the inserted block on a phone (inserted-375.png)', async () => {
      const drawn = await draw(viewer, dir, 'inserted', 'inserted-375.png', 'After the insert, read at 375 px', { width: 375, highlights: [{ block: 'inserted', code: 'inserted' }] });
      return `${drawn.boxes.length} boxes`;
    });
    await step(`on a ${big.blocks}-block page: insert then delete is byte-identical, a block past the limit is refused`, () => {
      expect(big.identical, 'the layout after insert and delete differs');
      expect(big.overLimit === 'layout.invalid-page', `inserting past 1,000 blocks gave ${big.overLimit}`);
      return `full solve ${big.solveMs} ms, insert ${big.insertMs} ms, delete ${big.deleteMs} ms`;
    });
    await step(`yarn layout:fuzz ${FUZZ.join(' ')} finds nothing`, () => runFuzz(join(dir, 'fuzz-report.md')));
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
