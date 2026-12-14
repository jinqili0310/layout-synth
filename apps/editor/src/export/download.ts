/** Download and Preview: the page as a self-contained HTML file (html.ts), with the pictures inlined. */
import { solve, type Layout, type LayoutPage } from '@layout-synth/layout';
import { RUNTIME } from 'virtual:page-runtime';
import fontUrl from '../../../../docs/layout/data/fonts/inter-latin-400-normal.woff?inline';
import { LOCAL_PREFIX, resolveImage } from '../io/localImages';
import pageCss from '../ui/page.css?raw';
import { buildPageHtml } from './html';
import type { ExportedPage } from './types';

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

/** The theme pack and section colours for the file, when the page has any. */
export type Colours = Pick<ExportedPage, 'sections' | 'tones' | 'theme'>;

/**
 * The page's HTML. `layout` is reused when it is the layout of exactly this page (the canvas's live layout);
 * otherwise, as when the canvas shows stand-ins for empty blocks, the page is solved here.
 */
export async function pageHtml(title: string, page: LayoutPage, layout: Layout | undefined, colours: Colours = {}): Promise<string> {
  const solved = layout ?? solve(page);
  const images = await localImages(page);
  return buildPageHtml({ title, heuristic: page.heuristic, ...(page.density ? { density: page.density } : {}), ...(page.spacing ? { spacing: page.spacing } : {}), layout: solved, blocks: page.blocks, images, ...colours }, { css: pageCss, fontUrl, runtime: RUNTIME });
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
