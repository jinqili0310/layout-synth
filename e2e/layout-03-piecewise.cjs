/**
 * Layout synthesizer, session 3: the piecewise solve across every width, end to end (docs/layout/COST.md 5).
 *
 *   node e2e/layout-03-piecewise.cjs        (yarn layout:e2e runs it after the earlier layers)
 *
 * solve(page) with the real solver (through scripts/layout/e2e/piecewise-cases.ts) for the mixed sample page
 * under two heuristics and a 200-block random page. Each whole-range layout/2 must pass the real verifier CLI
 * at every width from 320 to 2560 (exit 0, "ok"), read back with evaluateLayout exactly as a fresh one-width
 * search, and be byte-identical when solved twice. The sample page is drawn by the test-only viewer on both
 * sides of each tier boundary (559/560, 1023/1024), at the golden content cap (1440) and above it (2560).
 * Screenshots go to docs/layout/e2e-screenshots/03/.
 */
const { join } = require('node:path');
const { tsx, verifyCli, scratch, readJson, stepper, expect, openViewer } = require('./layout/harness.cjs');

const SHOTS = [
  ['sample-golden', 320], ['sample-golden', 375], ['sample-golden', 559], ['sample-golden', 560],
  ['sample-golden', 1023], ['sample-golden', 1024], ['sample-golden', 1440], ['sample-golden', 2560],
  ['sample-major-third', 1024], ['sample-major-third', 2560],
];

function checkCase(dir, c) {
  const page = join(dir, c.slug, 'page.json');
  const layout = join(dir, c.slug, 'layout.json');
  const run = verifyCli([page, layout]);
  expect(run.code === 0 && run.out === 'ok: no violations\n', `exit ${run.code}: ${run.out.slice(0, 600)}${run.err}`);
  expect(c.mismatches.length === 0, `evaluateLayout differs from a fresh search at ${c.mismatches.slice(0, 10).join(', ')}`);
  expect(c.deterministic, 'a second solve gave different bytes');
  return `${c.pieces} pieces (${c.instances} row instances), solved in ${c.solveMs} ms, ${c.checkedWidths} widths read back identical`;
}

function caption(w) {
  if (w === 559 || w === 1023) return 'last width of its tier';
  if (w === 560 || w === 1024) return 'first width of the next tier';
  if (w > 1440) return 'above the golden content cap (1440 px)';
  return '';
}

async function shoot(viewer, dir, cases, slug, w) {
  const c = cases.find((x) => x.slug === slug);
  const page = readJson(join(dir, slug, 'page.json'));
  const extra = caption(w);
  const drawn = await viewer.shoot(`${slug}-${w}.png`, {
    title: `solve(page) read at ${w} px: ${c.name}`, page, layout: readJson(join(dir, slug, 'layout.json')), width: w,
    note: `piece ${c.pieceAt[w]}${extra ? ` · ${extra}` : ''}`, report: { ok: true, violations: [] }, maxPx: 720, maxHeight: 1600,
  });
  expect(!drawn.problem && drawn.boxes.length === page.blocks.length, `drew ${drawn.boxes.length} of ${page.blocks.length} ${drawn.problem ?? ''}`);
  if (w > 1440 && slug === 'sample-golden') {
    const right = Math.max(...drawn.boxes.map((b) => b.x + b.width));
    const left = Math.min(...drawn.boxes.map((b) => b.x));
    expect(right - left <= 1440, `content spans ${right - left} px above the 1440 px cap`);
    expect(Math.abs(left - (w - right)) <= 1, `capped content is not centred: ${left} px left, ${w - right} px right`);
  }
  return `${drawn.boxes.length} boxes, ${drawn.height} px tall, piece ${c.pieceAt[w]}`;
}

async function main() {
  const dir = scratch('piecewise');
  const { step, finish } = stepper();
  console.log('Layout piecewise solve e2e (session 3)');
  const made = tsx('scripts/layout/e2e/piecewise-cases.ts', [dir]);
  if (made.code !== 0) throw new Error(`piecewise-cases failed:\n${made.err}`);
  const { cases } = readJson(join(dir, 'cases.json'));
  const viewer = await openViewer('03');
  try {
    for (const c of cases) {
      await step(`${c.name}: verifier CLI ok at every width 320-2560, read-back identical`, () => checkCase(dir, c));
    }
    await step('each tier boundary starts a new piece', () => {
      const golden = cases.find((x) => x.slug === 'sample-golden');
      for (const [a, b] of [[559, 560], [1023, 1024]]) {
        expect(golden.pieceAt[a].endsWith(`-${a}`) && golden.pieceAt[b].startsWith(`${b}-`), `${a}: ${golden.pieceAt[a]}, ${b}: ${golden.pieceAt[b]}`);
      }
      return `559 in ${golden.pieceAt[559]}, 560 in ${golden.pieceAt[560]}, 1023 in ${golden.pieceAt[1023]}, 1024 in ${golden.pieceAt[1024]}`;
    });
    for (const [slug, w] of SHOTS) {
      await step(`viewer draws ${slug} at ${w} px (${slug}-${w}.png)`, () => shoot(viewer, dir, cases, slug, w));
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
