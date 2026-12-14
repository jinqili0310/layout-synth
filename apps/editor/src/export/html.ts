/**
 * A downloaded page as one self-contained HTML file: the page's CSS with the font inlined, the layout and blocks
 * as JSON, and the runtime script that places them at the window's width.
 */
import { themeCss } from '../theme/css';
import { packById, schemeColours, type Pack } from '../theme/packs';
import type { ExportedPage } from './types';

export interface PageAssets {
  /** page.css as written. */
  css: string;
  /** The font file as a data URL, replacing the url() in page.css. */
  fontUrl: string;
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

export function inlineFont(css: string, fontUrl: string): string {
  return css.replace(/url\((['"]?)[^)'"]*\.woff\1\)/g, `url('${fontUrl}')`);
}

export function buildPageHtml(page: ExportedPage, assets: PageAssets): string {
  const pack = packById(page.theme);
  const runtime = assets.runtime.replace(/<\/script/gi, '<\\/script');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(page.title)}</title>`,
    `<style>${inlineFont(assets.css, assets.fontUrl)}\n${shellCss(pack)}\n${themeCss(pack)}</style>`,
    '</head>',
    '<body>',
    `<div id="page" class="lp-page" data-theme="${pack.id}"></div>`,
    `<script type="application/json" id="page-data">${scriptJson(page)}</script>`,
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
