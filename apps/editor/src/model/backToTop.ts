/**
 * The site's "Back to top" button (docs/editor/site.md): off unless the site has `backToTop`, so a site without it
 * stores and exports exactly as before. Its size is the scale's control (a one-line chip with one em of padding,
 * SPEC 2.5): 2 text lines high, and it sits one page margin in from the window's bottom corner.
 */
import type { TierData } from '@layout-synth/layout';
import type { Site } from './site';

export type BackToTopStyle = 'icon' | 'label';
export type BackToTopCorner = 'right' | 'left';

export interface BackToTop {
  /** A round icon button, or the icon with the label "Top". */
  style: BackToTopStyle;
  /** Absent means the bottom right corner. */
  corner?: 'left';
}

export const BACK_TO_TOP_LABEL = 'Back to top';
export const BACK_TO_TOP_TEXT = 'Top';

export function cornerOf(setting: BackToTop): BackToTopCorner {
  return setting.corner ?? 'right';
}

/** A stored setting, or undefined (off) when the value does not have its shape. */
export function readBackToTop(value: unknown): BackToTop | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { style, corner } = value as { style?: unknown; corner?: unknown };
  if (style !== 'icon' && style !== 'label') return undefined;
  return corner === 'left' ? { style, corner } : { style };
}

/** The site with the setting, or without it when off; the menu stays last, the order readSite reads it in. */
export function withBackToTop(site: Site, setting: BackToTop | undefined): Site {
  const { backToTop: _old, menu, ...rest } = site;
  return { ...rest, ...(setting ? { backToTop: setting } : {}), ...(menu ? { menu } : {}) };
}

/** The button's size and place at a width's tier: page pixels. */
export interface TopButtonMetrics {
  height: number;
  fontSize: number;
  lineHeight: number;
  /** In from the window's side and bottom edges. */
  inset: number;
  /** Space kept above anything it lifts over. */
  gap: number;
}

export function topButtonMetrics(tier: Pick<TierData, 'margin' | 'gutter' | 'textSize' | 'textLineHeight'>): TopButtonMetrics {
  return { height: 2 * tier.textLineHeight, fontSize: tier.textSize, lineHeight: tier.textLineHeight, inset: tier.margin, gap: tier.gutter };
}

/**
 * The button's distance from the window's bottom: its inset, raised above each thing under it that has come into
 * view (`tops`, window coordinates: the footer, and the bag when it is in the same corner), but never off the top.
 */
export function liftedBottom(metrics: TopButtonMetrics, viewportHeight: number, tops: readonly number[]): number {
  let bottom = metrics.inset;
  for (const top of tops) if (top < viewportHeight) bottom = Math.max(bottom, viewportHeight - top + metrics.gap);
  return Math.max(metrics.inset, Math.min(bottom, viewportHeight - metrics.height - metrics.inset));
}

/** Whether the button shows: only once the visitor has scrolled past one screen. */
export function topButtonShown(scrollY: number, viewportHeight: number): boolean {
  return scrollY > viewportHeight;
}
