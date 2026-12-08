/**
 * The derivation formulas of docs/layout/SPEC.md section 3, run once to write docs/layout/data/presets.json.
 * The JSON is normative; this file only documents and reproduces how its numbers were chosen.
 */

interface RatioDefinition {
  label: string;
  ratio: number;
  split: [number, number];
}

const RATIOS: Record<string, RatioDefinition> = {
  'minor-third': { label: 'modular scale, minor third (6:5)', ratio: 6 / 5, split: [6, 5] },
  'major-third': { label: 'modular scale, major third (5:4)', ratio: 5 / 4, split: [5, 4] },
  'perfect-fourth': { label: 'modular scale, perfect fourth (4:3)', ratio: 4 / 3, split: [4, 3] },
  'augmented-fourth': { label: 'modular scale, augmented fourth (sqrt 2)', ratio: Math.SQRT2, split: [7, 5] },
  'perfect-fifth': { label: 'modular scale, perfect fifth (3:2)', ratio: 3 / 2, split: [3, 2] },
  golden: { label: 'golden ratio', ratio: (1 + Math.sqrt(5)) / 2, split: [8, 5] },
};

const BODY_SIZE = 16;
const TIERS = [
  { columns: 4, minWidth: 320, maxWidth: 559, marginAtLeast: 16, gutterAtMost: 16, headingCap: 36 },
  { columns: 8, minWidth: 560, maxWidth: 1023, marginAtLeast: 32, gutterAtMost: 24, headingCap: 48 },
  { columns: 12, minWidth: 1024, maxWidth: 2560, marginAtLeast: 48, gutterAtMost: 32, headingCap: 72 },
] as const;
const LANES: Record<number, Record<'text' | 'wide' | 'full', [number, number]>> = {
  4: { text: [0, 3], wide: [0, 3], full: [0, 3] },
  8: { text: [2, 5], wide: [1, 6], full: [0, 7] },
  12: { text: [3, 8], wide: [2, 9], full: [0, 11] },
};

const roundHalfUp = (x: number): number => Math.floor(x + 0.5);
const ceilTo = (x: number, unit: number): number => unit * Math.ceil(x / unit);

function spacingScale(ratio: number, baseline: number): number[] {
  const members: number[] = [];
  for (let k = 0; members.length === 0 || (members.at(-1) ?? 0) < 128; k++) {
    const value = baseline * Math.max(1, roundHalfUp((8 * ratio ** k) / baseline));
    if (!members.includes(value)) members.push(value);
  }
  return members;
}

function smallestAtLeast(scale: number[], target: number): number {
  const found = scale.find((v) => v >= target);
  if (found === undefined) throw new Error(`no scale member >= ${target}`);
  return found;
}

function largestAtMost(scale: number[], target: number): number {
  const found = scale.filter((v) => v <= target).at(-1);
  if (found === undefined) throw new Error(`no scale member <= ${target}`);
  return found;
}

function headingSize(typeScale: number[], level: number, cap: number): number {
  for (let k = 4 - level; k >= 1; k--) {
    const size = typeScale[k];
    if (size !== undefined && size <= cap) return size;
  }
  return typeScale[1] ?? BODY_SIZE;
}

function tierTable(typeScale: number[], space: number[], baseline: number) {
  return TIERS.map((tier) => {
    const headingSizes = [1, 2, 3].map((level) => headingSize(typeScale, level, tier.headingCap));
    return {
      columns: tier.columns,
      minWidth: tier.minWidth,
      maxWidth: tier.maxWidth,
      margin: smallestAtLeast(space, tier.marginAtLeast),
      gutter: largestAtMost(space, tier.gutterAtMost),
      rowGap: largestAtMost(space, 24),
      sectionGap: smallestAtLeast(space, 48),
      textSize: BODY_SIZE,
      textLineHeight: ceilTo((3 * BODY_SIZE) / 2, baseline),
      headingSizes,
      headingLineHeights: headingSizes.map((s) => ceilTo((6 * s) / 5, baseline)),
      lanes: LANES[tier.columns],
    };
  });
}

export function buildPresets() {
  const presets: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(RATIOS)) {
    const baseline = def.ratio < 1.4 ? 4 : 8;
    const typeScale = [0, 1, 2, 3, 4].map((k) => roundHalfUp(BODY_SIZE * def.ratio ** k));
    const space = spacingScale(def.ratio, baseline);
    presets[key] = {
      label: def.label,
      ratio: Number(def.ratio.toFixed(6)),
      split: def.split,
      ratioPowers: [1, 2, 3, 4].map((k) => roundHalfUp(1e6 * def.ratio ** k)),
      baseline,
      maxContentWidth: def.ratio < 1.4 ? 1280 : 1440,
      typeScale,
      spacingScale: space,
      tiers: tierTable(typeScale, space, baseline),
    };
  }
  return { format: 'layout-presets/1', presets };
}
