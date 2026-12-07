/**
 * Layout synthesizer, session 1: the independent verifier end to end (docs/layout/SPEC.md section 9).
 *
 *   node e2e/layout-01-verifier.cjs        (or yarn layout:e2e)
 *
 * Runs the real CLI (`yarn layout:verify`, packages/layout-verify/src/cli.ts) on:
 *   1. passing layouts: the hand-made fixture and the all-alone construction of SPEC 8 for the mixed sample
 *      page, the same page under a modular scale, and a 120-block random page; each must exit 0 with "ok";
 *   2. every failing fixture of the verifier's tests (one per violation code); each must exit 1 and report
 *      exactly its code, block and first width, in the text and the --json output;
 *   3. usage errors, which must exit 2 with the usage line.
 * Each layout is drawn by the test-only viewer (e2e/layout/viewer.html) with the verifier's report; failing
 * ones with the responsible block outlined. Screenshots go to docs/layout/e2e-screenshots/01/.
 */
const { join } = require('node:path');
const { tsx, verifyCli, scratch, readJson, stepper, expect, openViewer } = require('./layout/harness.cjs');

const PASS_SHOTS = [
  ['construct-sample', 375, 'pass-sample-375.png'],
  ['construct-sample', 768, 'pass-sample-768.png'],
  ['construct-sample', 1440, 'pass-sample-1440.png'],
  ['construct-modular', 1440, 'pass-modular-1440.png'],
  ['construct-random', 1280, 'pass-random-1280.png'],
];

function files(dir, slug) {
  return { page: join(dir, slug, 'page.json'), layout: join(dir, slug, 'layout.json') };
}

function checkFailure(dir, c) {
  const f = files(dir, c.slug);
  const text = verifyCli([f.page, f.layout]);
  expect(text.code === 1, `exit ${text.code}, expected 1:\n${text.out}${text.err}`);
  const prefix = `${c.expect.code}\t${c.expect.block ?? '-'}\t${c.expect.from}-`;
  expect(text.out.split('\n').some((l) => l.startsWith(prefix)), `no line starting "${prefix}" in:\n${text.out}`);
  const json = verifyCli([f.page, f.layout, '--json']);
  expect(json.code === 1, `--json exit ${json.code}`);
  const report = JSON.parse(json.out);
  expect(!report.ok && Object.keys(report.counts).join() === c.expect.code, `counts ${JSON.stringify(report.counts)}`);
  return report;
}

async function main() {
  const dir = scratch('verifier');
  const { step, finish } = stepper();
  console.log('Layout verifier e2e (session 1)');
  const made = tsx('scripts/layout/e2e/verifier-cases.ts', [dir]);
  if (made.code !== 0) throw new Error(`case generator failed:\n${made.err}`);
  const cases = readJson(join(dir, 'cases.json'));
  const viewer = await openViewer('01');
  const reports = new Map();
  try {
    for (const c of cases.filter((x) => x.expect === 'ok')) {
      await step(`CLI exits 0 on ${c.name}`, () => {
        const f = files(dir, c.slug);
        const run = verifyCli([f.page, f.layout]);
        expect(run.code === 0 && run.out === 'ok: no violations\n' && run.err === '', `exit ${run.code}: ${run.out}${run.err}`);
        reports.set(c.slug, JSON.parse(verifyCli([f.page, f.layout, '--json']).out));
        return run.out.trim();
      });
    }
    for (const [slug, width, file] of PASS_SHOTS) {
      await step(`viewer draws ${slug} at ${width} px (${file})`, async () => {
        const f = files(dir, slug);
        const page = readJson(f.page);
        const drawn = await viewer.shoot(file, { title: `Passing: ${cases.find((c) => c.slug === slug).name}`, page, layout: readJson(f.layout), width, report: reports.get(slug) });
        expect(!drawn.problem && drawn.boxes.length === page.blocks.length, `drew ${drawn.boxes.length} of ${page.blocks.length} blocks ${drawn.problem ?? ''}`);
        return `${drawn.boxes.length} boxes, ${drawn.height} px tall`;
      });
    }
    for (const c of cases.filter((x) => x.expect !== 'ok')) {
      await step(`CLI exits 1 with ${c.expect.code}: ${c.name}`, async () => {
        const report = checkFailure(dir, c);
        const f = files(dir, c.slug);
        const drawn = await viewer.shoot(`${c.slug}.png`, {
          title: `Failing fixture: ${c.name}`, page: readJson(f.page), layout: readJson(f.layout), width: c.expect.from, report,
          highlights: c.expect.block ? [{ block: c.expect.block, code: c.expect.code }] : [],
        });
        const absent = c.expect.code === 'coverage.blocks' && drawn.missingHighlights.length > 0;
        expect(absent || drawn.missingHighlights.length === 0, `highlighted block not drawn: ${drawn.missingHighlights}`);
        const how = absent ? ', absent from every row there' : '';
        return `${c.expect.block ?? 'no block'} from ${c.expect.from} px${how}${drawn.problem ? ` (${drawn.problem})` : ''}`;
      });
    }
    await step('CLI exits 2 with the usage line on bad arguments or a missing file', () => {
      const f = files(dir, 'fixture');
      const runs = [[f.page], [f.page, join(dir, 'missing.json')], [f.page, f.layout, '--max', 'x'], [f.page, f.layout, '--colour']];
      for (const args of runs) {
        const run = verifyCli(args);
        expect(run.code === 2 && run.err.includes('usage: layout-verify'), `${args.join(' ')}: exit ${run.code} ${run.err}`);
      }
      return `${runs.length} cases`;
    });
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
