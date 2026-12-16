/**
 * "Your colour" (docs/editor/themes.md, R38): a whole pack derived from one picked colour, deterministically and
 * with no AI. The pick seeds the theme; it never paints an element itself. Neutrals are greys tinted with the pick's
 * hue; the accent is the pick, with its lightness nudged to the nearest value that passes every contrast rule of
 * themes.json in every section colour. The id carries the pick, so the same pick always gives the same pack.
 */
import themesJson from '../../../../docs/editor/themes.json';
import { contrast } from './colour';
import { hexToOklch, oklchToHex, type Oklch } from './oklch';
import type { Pack } from './packs';

export type Base = 'light' | 'dark';

/** The picked colour, the light or dark base, and the built-in Look whose font pairing the pack uses. */
export interface CustomPick {
  hex: string;
  base: Base;
  fonts: string;
}

export interface CustomResult {
  pack: Pack;
  /** The picked colour and the accent it became, when it had to be nudged for readability. */
  adjusted?: { from: string; to: string };
}

const ID = /^custom-([0-9a-f]{6})-(light|dark)-([a-z]+)$/;
const BUILT_IN = themesJson.packs as readonly { id: string; fonts: Pack['fonts'] }[];
const SCHEMES = themesJson.schemes as Readonly<Record<string, Readonly<Record<string, string>>>>;
const RULES = themesJson.rules as readonly { fg: string; bg: string; min: number }[];

/** Lightness, share of the pick's chroma, and the chroma cap of each derived role. */
type Tint = readonly [number, number, number];
const NEUTRALS: Readonly<Record<Base, Readonly<Record<string, Tint>>>> = {
  light: {
    background: [0.995, 0.1, 0.006], surface: [1, 0, 0], soft: [0.965, 0.3, 0.03], line: [0.9, 0.25, 0.03],
    field: [0.6, 0.3, 0.04], ink: [0.27, 0.3, 0.04], muted: [0.47, 0.3, 0.04], title: [0.22, 0.35, 0.05],
    onAccent: [1, 0, 0], accentSoft: [0.92, 0.5, 0.07], inverse: [0.24, 0.3, 0.05], inverseSoft: [0.3, 0.3, 0.05],
    inverseLine: [0.4, 0.3, 0.05], onInverse: [1, 0, 0], inverseMuted: [0.82, 0.2, 0.03],
  },
  dark: {
    background: [0.19, 0.3, 0.03], surface: [0.24, 0.3, 0.035], soft: [0.215, 0.3, 0.03], line: [0.33, 0.3, 0.04],
    field: [0.62, 0.3, 0.04], ink: [0.93, 0.15, 0.02], muted: [0.77, 0.2, 0.03], title: [0.99, 0.05, 0.01],
    onAccent: [0.17, 0.5, 0.06], accentSoft: [0.34, 0.5, 0.08], inverse: [0.97, 0.15, 0.015], inverseSoft: [1, 0, 0],
    inverseLine: [0.89, 0.2, 0.03], onInverse: [0.2, 0.4, 0.05], inverseMuted: [0.46, 0.3, 0.04],
  },
};

export function customId({ hex, base, fonts }: CustomPick): string {
  return `custom-${hex.replace('#', '').toLowerCase()}-${base}-${fonts}`;
}

/** The pick a "Your colour" id carries, or undefined when it is not one (or names an unknown font pairing). */
export function readCustomId(id: unknown): CustomPick | undefined {
  const m = typeof id === 'string' ? ID.exec(id) : null;
  if (!m?.[1] || !m[3] || !BUILT_IN.some((p) => p.id === m[3])) return undefined;
  return { hex: `#${m[1]}`, base: m[2] === 'dark' ? 'dark' : 'light', fonts: m[3] };
}

export function isCustomId(id: unknown): boolean {
  return readCustomId(id) !== undefined;
}

/** Every contrast rule, in every section colour, that names one of `roles` and fails. */
function failures(roles: Readonly<Record<string, string>>, only?: readonly string[]): string[] {
  const out: string[] = [];
  for (const [tone, scheme] of Object.entries(SCHEMES)) {
    for (const rule of RULES) {
      const fg = scheme[rule.fg] ?? '';
      const bg = scheme[rule.bg] ?? '';
      if (only && !only.includes(fg) && !only.includes(bg)) continue;
      const [a, b] = [roles[fg], roles[bg]];
      if (!a || !b || contrast(a, b) < rule.min) out.push(`${tone}: ${rule.fg} on ${rule.bg}`);
    }
  }
  return out;
}

/** The lightness in [from, to] nearest `from` whose colour passes `ok`; `to` must pass. */
function nearestPassing(seed: Oklch, from: number, to: number, ok: (hex: string) => boolean): string {
  let [near, far] = [from, to];
  let best = oklchToHex({ ...seed, l: to });
  for (let i = 0; i < 30; i += 1) {
    const mid = (near + far) / 2;
    const hex = oklchToHex({ ...seed, l: mid });
    if (ok(hex)) [far, best] = [mid, hex];
    else near = mid;
  }
  return best;
}

function neutrals(seed: Oklch, base: Base): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [role, [l, share, cap]] of Object.entries(NEUTRALS[base])) {
    out[role] = oklchToHex({ l, c: Math.min(seed.c * share, cap), h: seed.h });
  }
  return out;
}

/** Derives the pack; the accent keeps the pick exactly when the pick already passes every rule as accent. */
export function deriveCustom(pick: CustomPick): CustomResult {
  const hex = pick.hex.toLowerCase();
  const seed = hexToOklch(hex);
  const roles = neutrals(seed, pick.base);
  const light = pick.base === 'light';
  const passes = (role: string, roleHex: string) => failures({ ...roles, [role]: roleHex }, [role]).length === 0;
  const accentOk = (h: string) => passes('accent', h);
  roles.accent = accentOk(hex) ? hex : nearestPassing(seed, seed.l, light ? 0 : 1, accentOk);
  const inverseSeed = { ...seed, c: Math.min(seed.c, 0.16) };
  const start = light ? 0.8 : 0.45;
  const inverseOk = (h: string) => passes('inverseAccent', h);
  const startHex = oklchToHex({ ...inverseSeed, l: start });
  roles.inverseAccent = inverseOk(startHex) ? startHex : nearestPassing(inverseSeed, start, light ? 1 : 0, inverseOk);
  const fonts = BUILT_IN.find((p) => p.id === pick.fonts)?.fonts ?? { display: 'inter', body: 'inter' };
  const pack: Pack = {
    id: customId(pick), name: 'Your colour', description: `A Look derived from ${hex}.`, dark: !light, fonts, roles,
  };
  return roles.accent === hex ? { pack } : { pack, adjusted: { from: hex, to: roles.accent } };
}

const CACHE = new Map<string, CustomResult>();

/** The derived result for a "Your colour" id, or undefined when `id` is not one. Cached: derivation is pure. */
export function customResult(id: string | undefined): CustomResult | undefined {
  if (id === undefined) return undefined;
  const hit = CACHE.get(id);
  if (hit) return hit;
  const pick = readCustomId(id);
  if (!pick) return undefined;
  const result = deriveCustom(pick);
  CACHE.set(id, result);
  return result;
}

export function customPack(id: string | undefined): Pack | undefined {
  return customResult(id)?.pack;
}

/** Every rule a derived pack fails, in every section colour (for the sweep test). */
export function customFailures(pack: Pack): string[] {
  return failures(pack.roles);
}
