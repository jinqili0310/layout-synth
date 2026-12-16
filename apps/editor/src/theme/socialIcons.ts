/**
 * The footer's social icons (SPEC 2.5 footer `social`): simple generic line drawings, one per platform, bundled
 * here so a page never loads an icon or calls a platform. They are not the platforms' logos, only hints of them.
 * A footer draws each as a mask in the Look's title colour (page.css `.lc-social`); themeCss writes one rule per
 * icon, and the Block tab draws the same paths.
 */
import { SOCIAL_KINDS, type SocialKind } from '../model/footerSocial';

/** Paths on a 24 by 24 grid, stroked at 1.75 with round ends. */
export const SOCIAL_PATHS: Readonly<Record<SocialKind, string>> = {
  instagram: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17.5 6.5h.01',
  facebook: 'M15 3h-2a4 4 0 0 0-4 4v14M6 11h8',
  tiktok: 'M14 3v12a4 4 0 1 1-4-4M14 3c.5 3 2.5 5 6 5',
  x: 'M4 4l16 16M20 4L4 20',
  youtube: 'M5 5h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM10 9v6l5-3z',
  pinterest: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 21l2.5-10M10 13.5c3 1 6-1 5.5-4S11 6 9 8.5',
  linkedin: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 10v7M8 7v.01M12 17v-4a2.5 2.5 0 0 1 5 0v4M12 10v7',
  email: 'M3 6h18v12H3zM3 6l9 7 9-7',
};

export function socialSvg(kind: SocialKind, colour = 'black'): string {
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${colour}' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'><path d='${SOCIAL_PATHS[kind]}'/></svg>`;
}

/** One CSS rule per platform: the drawing as the mask of `.lc-social-<kind>`. */
export function socialCss(): string {
  return SOCIAL_KINDS.map((kind) => `.lc-social-${kind}{--lc-icon:url("data:image/svg+xml,${encodeURIComponent(socialSvg(kind))}")}`).join('\n');
}
