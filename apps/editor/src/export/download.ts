/** Download and Preview: the page as a self-contained HTML file (html.ts), with the pictures inlined. */
import { solve, type Layout, type LayoutPage } from '@layout-synth/layout';
import { RUNTIME } from 'virtual:page-runtime';
import fontMetrics from '../../../../docs/layout/data/font-metrics.json';
import { LOCAL_PREFIX, resolveImage } from '../io/localImages';
import { themeCss } from '../theme/css';
import { packById } from '../theme/packs';
import pageCss from '../ui/page.css?raw';
import { buildPageHtml } from './html';
import type { ExportedPage, LiveData } from './types';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('the picture could not be read'));
    reader.readAsDataURL(blob);
  });
}

/** Pictures kept in this browser, as data URLs, so the file works anywhere. */
async function localImages(page: LayoutPage): Promise<Record<string, string>> {
  const images: Record<string, string> = {};
  for (const block of page.blocks) {
    if (block.kind !== 'image' || !block.src.startsWith(LOCAL_PREFIX) || images[block.src]) continue;
    try {
      const url = await resolveImage(block.src);
      images[block.src] = await blobToDataUrl(await (await fetch(url)).blob());
    } catch {
      // A missing picture stays a broken image in the file, as it is on the canvas.
    }
  }
  return images;
}

const FONT_FILES = import.meta.glob<string>('../../../../docs/layout/data/fonts/*.woff', { query: '?inline', import: 'default' });

/** The Looks' fonts as data URLs by file name; only these are embedded. */
async function fontUrls(themes: readonly (string | undefined)[]): Promise<Record<string, string>> {
  const ids = new Set(themes.flatMap((theme) => [packById(theme).fonts.display, packById(theme).fonts.body]));
  const urls: Record<string, string> = {};
  for (const id of ids) {
    const file = fontMetrics.fonts.find((f) => f.id === id)?.file.split('/').pop() ?? '';
    const load = Object.entries(FONT_FILES).find(([path]) => path.endsWith(`/${file}`))?.[1];
    if (load) urls[file] = await load();
  }
  return urls;
}

/** The theme pack and section colours for the file, when the page has any. */
export type Colours = Pick<ExportedPage, 'sections' | 'tones' | 'theme'>;

/** One page to export: `layout` when it is already solved (the canvas's live layout, or Preview's solver worker). */
export interface PageSource {
  title: string;
  page: LayoutPage;
  layout?: Layout;
  colours: Colours;
  live?: LiveData;
}

async function exported({ title, page, layout, colours, live }: PageSource): Promise<ExportedPage> {
  const { heuristic, variant, density, spacing, fonts, blocks } = page;
  return {
    title, heuristic, ...(variant ? { variant } : {}), ...(density ? { density } : {}), ...(spacing ? { spacing } : {}), ...(fonts ? { fonts } : {}),
    layout: layout ?? solve(page), blocks, images: await localImages(page), ...colours, ...(live ? { live } : {}),
  };
}

/**
 * The page's HTML. Without a layout, as when the canvas shows stand-ins for empty blocks, the page is solved here.
 */
export async function pageHtml(source: PageSource): Promise<string> {
  return buildPageHtml(await exported(source), { css: pageCss, fontUrls: await fontUrls([source.colours.theme]), runtime: RUNTIME });
}

/** Preview's document: the start page, with the site's other pages and Looks for its links to show (router.ts). */
export async function siteHtml(start: PageSource, others: readonly PageSource[]): Promise<string> {
  const all = [start, ...others];
  const themes = Object.fromEntries(all.map((s) => packById(s.colours.theme)).map((pack) => [pack.id, themeCss(pack)]));
  const pages = await Promise.all(others.map(exported));
  const fonts = await fontUrls(all.map((s) => s.colours.theme));
  return buildPageHtml(await exported(start), { css: pageCss, fontUrls: fonts, runtime: RUNTIME }, { pages, themes });
}

export function saveFile(name: string, html: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
