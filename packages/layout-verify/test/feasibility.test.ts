import { describe, expect, it } from 'vitest';
import { createGrid, fillGrid } from '../src/checks/geometry';
import { spacingProblems } from '../src/checks/spacing';
import { ADVANCES, DENSITIES, PRESETS, UNITS_PER_EM, imageCapAt, tiersAt, type Density, type SpacingOffsets } from '../src/data';
import { SPACING_FIELDS } from '../src/scales';
import { verify } from '../src/verify';
import { presetKey, type Block, type Heuristic, type Page } from '../src/types';
import { constructAlone } from './construct';

/** The widest word the limits allow: widest glyphs first, then the widest glyph that still fits. */
function widestWord(maxUnits: number): string {
  const glyphs = [...ADVANCES.entries()].filter(([cp, adv]) => adv > 0 && cp > 32).sort((a, b) => b[1] - a[1]);
  let word = '';
  let used = 0;
  for (const [cp, adv] of glyphs) {
    while (used + adv <= maxUnits) {
      word += String.fromCharCode(cp);
      used += adv;
    }
  }
  return word;
}

const TEXT_WORD = widestWord(14 * UNITS_PER_EM);
const HEADING_WORD = widestWord((15 * UNITS_PER_EM) / 2);
const PART_WORD = widestWord(8 * UNITS_PER_EM);
const LABEL = widestWord(9 * UNITS_PER_EM);
const DISPLAY = widestWord((9 * UNITS_PER_EM) / 2);

/** Composites at their limits: the widest words, labels and display words, and the most parts (SPEC 2.5). */
function worstComposites(): Block[] {
  const words = (count: number) => Array.from({ length: count }, () => PART_WORD).join(' ');
  const labels = (count: number) => Array.from({ length: count }, () => LABEL);
  return [
    { id: 'list', kind: 'list', style: 'numbered', items: Array.from({ length: 12 }, () => words(3)) },
    { id: 'quote', kind: 'quote', text: words(6), cite: PART_WORD },
    { id: 'qa', kind: 'qa', question: words(2), answer: words(9) },
    { id: 'divider', kind: 'divider' },
    { id: 'buttons', kind: 'buttons', labels: labels(3) },
    { id: 'menu', kind: 'menu', brand: LABEL, links: labels(6) },
    { id: 'card', kind: 'card', title: PART_WORD, text: words(3) },
    { id: 'number', kind: 'number', value: DISPLAY, label: PART_WORD },
    { id: 'price', kind: 'price', plan: PART_WORD, amount: DISPLAY, period: PART_WORD, features: Array.from({ length: 8 }, () => PART_WORD) },
    { id: 'chart', kind: 'chart', title: PART_WORD, bars: labels(12).map((label, i) => ({ label, value: i * 9e7 })) },
    { id: 'rating', kind: 'rating', question: PART_WORD },
    { id: 'steps', kind: 'steps', title: PART_WORD, steps: labels(6) },
    { id: 'form', kind: 'form', title: PART_WORD, fields: labels(8), submit: LABEL },
    { id: 'footer', kind: 'footer', text: words(2), links: labels(6) },
    { id: 'banner', kind: 'banner', items: labels(8) },
  ];
}

function worstCasePage(heuristic: Heuristic, density?: Density, spacing?: SpacingOffsets): Page {
  const image = (id: string, aspect: number[], cropTolerance: number): Block => ({ id, kind: 'image', src: `${id}.jpg`, aspect, cropTolerance, minWidth: 224, maxWidth: 720 });
  const blocks: Block[] = [
    { id: 'h1', kind: 'heading', level: 1, text: `${HEADING_WORD} ${HEADING_WORD}` },
    { id: 'h2', kind: 'heading', level: 2, text: HEADING_WORD },
    { id: 'h3', kind: 'heading', level: 3, text: HEADING_WORD },
    { id: 'long', kind: 'text', text: Array.from({ length: 40 }, () => TEXT_WORD).join(' '), minWidth: 224, maxWidth: 720 },
    { id: 'short', kind: 'text', text: 'i', minWidth: 224, maxWidth: 720 },
    image('widest', [4, 1], 10),
    image('square', [1, 1], 10),
    image('portrait', [2, 3], 50),
    image('nearly-square', [10, 11], 10),
    image('odd-terms', [9973, 2500], 10),
    ...worstComposites(),
  ];
  return { format: 'layout-page/1', heuristic, ...(density === undefined ? {} : { density }), ...(spacing ? { spacing } : {}), blocks };
}

const HEURISTICS: Heuristic[] = [...PRESETS.keys()].map((key) => (key === 'golden' ? { kind: 'golden' } : { kind: 'modular', ratio: key }));
const name = (h: Heuristic): string => (h.kind === 'golden' ? 'golden' : h.ratio);
const CASES: [string, Heuristic, Density][] = HEURISTICS.flatMap((h) => DENSITIES.map((d): [string, Heuristic, Density] => [name(h), h, d]));

const legal = (heuristic: Heuristic, spacing: SpacingOffsets): boolean =>
  spacingProblems({ format: 'layout-page/1', heuristic, spacing, blocks: [] }).length === 0;

/** A role's least and greatest legal offset with the other roles at 0 (SPEC 3.5). */
function roleRange(heuristic: Heuristic, field: (typeof SPACING_FIELDS)[number]): [number, number] {
  const ok = Array.from({ length: 17 }, (_, i) => i - 8).filter((o) => legal(heuristic, { [field]: o }));
  return [Math.min(...ok), Math.max(...ok)];
}

/** Every role at its extreme (index 0 least, 1 greatest), moved back toward 0 role by role until legal. */
function allExtreme(heuristic: Heuristic, end: 0 | 1): SpacingOffsets {
  const spacing: SpacingOffsets = Object.fromEntries(SPACING_FIELDS.map((f) => [f, roleRange(heuristic, f)[end]]));
  for (const field of SPACING_FIELDS) {
    while (!legal(heuristic, spacing) && (spacing[field] ?? 0) !== 0) spacing[field] = (spacing[field] ?? 0) - Math.sign(spacing[field] ?? 0);
  }
  return spacing;
}

/** The extreme legal spacings of a preset: each role at its least and greatest offset alone, then all together. */
function extremeSpacings(heuristic: Heuristic): SpacingOffsets[] {
  const alone = SPACING_FIELDS.flatMap((field) => roleRange(heuristic, field).map((o) => ({ [field]: o })));
  return [...alone, allExtreme(heuristic, 0), allExtreme(heuristic, 1)];
}

const SPACING_CASES: [string, string, Heuristic, SpacingOffsets][] = HEURISTICS.flatMap((h) =>
  extremeSpacings(h).map((s): [string, string, Heuristic, SpacingOffsets] => [name(h), JSON.stringify(s), h, s]),
);

/** The text-lane width at w for one tier (SPEC 3.2, 3.3). */
function textLane(tier: ReturnType<typeof tiersAt>[number], w: number, maxContentWidth: number): number {
  const grid = createGrid();
  fillGrid(grid, w, tier, maxContentWidth);
  return (grid.right[tier.lanes.text.last] ?? 0) - (grid.left[tier.lanes.text.first] ?? 0);
}

const STEP: Record<Density, number> = { tight: -1, normal: 0, roomy: 1 };

/** A legal page for every total margin and gutter step in -9..9 that some density and spacing reach (SPEC 3.5). */
function marginGutterPages(heuristic: Heuristic): Page[] {
  const out: Page[] = [];
  for (let margin = -9; margin <= 9; margin++) {
    for (let gutter = -9; gutter <= 9; gutter++) {
      const density = DENSITIES.find((d) => Math.abs(margin - STEP[d]) <= 8 && Math.abs(gutter - STEP[d]) <= 8);
      if (density === undefined) continue;
      const o = STEP[density];
      const spacing = { margin: margin - o, gutter: gutter - o, rowGap: -o, sectionGap: -o };
      const page: Page = { format: 'layout-page/1', heuristic, density, spacing, blocks: [] };
      if (spacingProblems(page).length === 0) out.push(page);
    }
  }
  return out;
}

describe('feasibility (SPEC 8)', () => {
  it('uses words at the input limits', () => {
    expect(verify(worstCasePage({ kind: 'golden' }), { format: 'layout/2', frames: [], rows: [] }).counts['input.limit']).toBeUndefined();
    expect(verify({ ...worstCasePage({ kind: 'golden' }), blocks: [{ id: 'x', kind: 'text', text: `${TEXT_WORD}M` }] }, {}).counts['input.limit']).toBe(1);
    const over: Block[] = [
      { id: 'w', kind: 'quote', text: `${PART_WORD}M` },
      { id: 'l', kind: 'buttons', labels: [`${LABEL}M`] },
      { id: 'd', kind: 'number', value: `${DISPLAY}M`, label: 'x' },
      { id: 'b', kind: 'chart', title: 'x', bars: [{ label: `${LABEL}M`, value: 1 }] },
    ];
    expect(verify({ ...worstCasePage({ kind: 'golden' }), blocks: over }, {}).counts['input.limit']).toBe(4);
  });

  it.each(CASES)('the all-alone layout passes every rule for %s at %s density', (_key, heuristic, density) => {
    const page = worstCasePage(heuristic, density);
    const report = verify(page, constructAlone(page));
    expect(report.violations).toEqual([]);
  });

  it.each(SPACING_CASES)('the all-alone layout passes every rule for %s with spacing %s', (_key, _s, heuristic, spacing) => {
    expect(legal(heuristic, spacing)).toBe(true);
    const page = worstCasePage(heuristic, undefined, spacing);
    expect(verify(page, constructAlone(page)).violations).toEqual([]);
  });

  it.each(HEURISTICS.map((h) => [name(h), h] as const))('a %s text lane fits under the image cap at every legal margin and gutter step', (_key, heuristic) => {
    const preset = PRESETS.get(presetKey(heuristic));
    if (!preset) throw new Error('no preset');
    const over: string[] = [];
    const pages = marginGutterPages(heuristic);
    expect(pages.length).toBeGreaterThan(4);
    for (const page of pages) {
      for (const tier of tiersAt(preset, page.density, page.spacing).filter((t) => t.columns !== 8)) {
        for (let w = tier.minWidth; w <= tier.maxWidth; w++) {
          const lane = Math.ceil(textLane(tier, w, preset.maxContentWidth) / preset.baseline) * preset.baseline;
          if (lane > imageCapAt(w)) over.push(`${JSON.stringify(page.spacing)} ${page.density ?? ''} at ${w}`);
        }
      }
    }
    expect(over).toEqual([]);
  });
});
