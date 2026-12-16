/**
 * The marks of the surface kinds (SPEC 2.5 "Surfaces"): a card or price is a panel padded alike on all four
 * sides, its accent edge its top border, following the rounded corners (page.css `--lp-edge`, set per Look). A
 * footer's surface is its section (footerMarks.ts). compositeMarks.ts calls these.
 */
import type { PartBox } from '@layout-synth/layout';
import { lineMarks, plate, shape, SURFACE_PAD, type Ctx } from './markHelpers';

type Parts = ReadonlyMap<string, PartBox>;
const DOT = 6;

function linesOf(c: Ctx, parts: Parts, prefix: string, cls: string): void {
  for (const [role, box] of parts) if (role === prefix || role.startsWith(`${prefix}-`)) lineMarks(c, box, cls);
}

/** A hairline across the inner width of a surface, in the middle of a `space(1)` part. */
function innerRule(c: Ctx, box: PartBox | undefined, pad: number): void {
  if (box) shape(c, 'lc-divider', pad, box.top + Math.floor(box.height / 2), c.width - 2 * pad, 1);
}

export function cardMarks(c: Ctx, parts: Parts, icon: string | undefined): void {
  plate(c, 'lc-card', 0, 0, c.width, c.height);
  const title = parts.get('title');
  if (icon !== undefined && title) shape(c, `lc-icon lc-icon-${icon}`, SURFACE_PAD * c.size, title.top, c.L, c.L);
  linesOf(c, parts, 'title', 'lc-title');
  linesOf(c, parts, 'text', 'lc-muted');
}

export function priceMarks(c: Ctx, parts: Parts, display: (box: PartBox, cls: string) => void): void {
  plate(c, 'lc-card', 0, 0, c.width, c.height);
  linesOf(c, parts, 'plan', 'lc-title');
  const amount = parts.get('amount');
  if (amount) display(amount, 'lc-big');
  linesOf(c, parts, 'period', 'lc-muted');
  innerRule(c, parts.get('rule'), SURFACE_PAD * c.size);
  for (const [role, box] of parts) {
    if (!role.startsWith('feature-')) continue;
    shape(c, 'lc-check', (SURFACE_PAD + 0.5) * c.size - DOT / 2, box.top + c.L / 2 - DOT / 2, DOT, DOT);
    lineMarks(c, box, 'lc-feature');
  }
}
