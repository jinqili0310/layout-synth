/**
 * A downloaded page as one self-contained HTML file: the page's CSS with its Look's fonts inlined, the layout and blocks
 * as JSON, and the runtime script that places them at the window's width and makes its links and buttons work.
 */
import { logoCss } from '../model/logo';
import { themeCss } from '../theme/css';
import { packById, schemeColours, type Pack } from '../theme/packs';
import { LIVE_CSS } from './liveCss';
import type { ExportedPage, SiteBundle } from './types';

export interface PageAssets {
  /** page.css as written. */
  css: string;
  /** Data URLs by font file name (e.g. "inter-latin-400-normal.woff") for the fonts the page uses. */
  fontUrls: Readonly<Record<string, string>>;
  /** The bundled runtime script (virtual:page-runtime). */
  runtime: string;
}

/** The page around the laid-out content; its background is the theme's page background, like the canvas. */
function shellCss(pack: Pack): string {
  return `html,body{margin:0;padding:0;background:${schemeColours(pack, 'background').bg}}body{overflow-x:hidden}#page{margin:0 auto}
.lp-content{position:absolute;left:0;right:0}`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));
}

/** JSON that is safe inside a <script> element. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

const FONT_URL = /url\((['"]?)([^)'"]*\.woff)\1\)/;

/** page.css with each @font-face the page uses pointing at its data URL; the faces it does not use are dropped. */
export function inlineFonts(css: string, urls: Readonly<Record<string, string>>): string {
  return css.replace(/@font-face\s*\{[^}]*\}\s*/g, (face) => {
    const file = FONT_URL.exec(face)?.[2]?.split('/').pop();
    const url = file === undefined ? undefined : urls[file];
    return url === undefined ? '' : face.replace(FONT_URL, `url('${url}')`);
  });
}

/** The site's logo, when it has one: the marks' picture and the page's icon. */
function logoHead(page: ExportedPage): string[] {
  const logo = page.live?.logo;
  return logo ? [`<link rel="icon" href="${escapeHtml(logo.src)}">`, `<style id="lp-logo">${logoCss(logo)}</style>`] : [];
}

/** One page; with `site`, Preview's site bundle, whose links show its other pages in the same document. */
export function buildPageHtml(page: ExportedPage, assets: PageAssets, site?: SiteBundle): string {
  const pack = packById(page.theme);
  const runtime = assets.runtime.replace(/<\/script/gi, '<\\/script');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(page.title)}</title>`,
    `<style>${inlineFonts(assets.css, assets.fontUrls)}\n${shellCss(pack)}\n${LIVE_CSS}</style>`,
    `<style id="lp-theme">${themeCss(pack)}</style>`,
    ...logoHead(page),
    '</head>',
    '<body>',
    `<div id="page" class="lp-page" data-theme="${pack.id}"></div>`,
    `<script type="application/json" id="page-data">${scriptJson(page)}</script>`,
    ...(site ? [`<script type="application/json" id="site-data">${scriptJson(site)}</script>`] : []),
    `<script>${runtime}</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** "My page!" -> "my-page.html". */
export function fileNameFor(title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${slug || 'page'}.html`;
}
