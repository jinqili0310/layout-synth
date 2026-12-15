/**
 * Draws an exported page at the window's width with the editor's own placement and line breaking (geometry.ts,
 * SPEC 4.3), so the file looks the same as the canvas at every width. runtime.ts runs it; live.ts then turns the
 * drawn menus, buttons and forms into working ones.
 */
import { breakLines, measureText, type Block, type CompositeBlock, type FontData, type PageFonts } from '@layout-synth/layout';
import { compositeMarks } from '../model/compositeMarks';
import { markStyle } from '../model/markHelpers';
import { centreOffset, drawnRect, placeLayout, slantClip, type PlacedBox } from '../model/geometry';
import { sectionBands } from '../model/sections';
import type { SectionTone } from '../model/doc';
import { packPageFonts } from '../theme/fonts';
import { packById, picturePalette, type Pack } from '../theme/packs';
import { pictureMarkup } from '../theme/pictureMarkup';
import { PAGE_PADDING, type ExportedPage } from './types';

const MIN_WIDTH = 320;
const MAX_WIDTH = 2560;

function el(tag: string, className: string, style: Partial<Record<'left' | 'top' | 'width' | 'height', number>> = {}): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  for (const [key, value] of Object.entries(style)) node.style.setProperty(key, `${value}px`);
  return node;
}

function textNode(box: PlacedBox, block: Block & { text: string }, font: FontData): HTMLElement {
  const size = box.fontSize ?? 16;
  const tag = block.kind === 'heading' ? `h${block.level}` : 'p';
  const node = el(tag, block.kind === 'heading' ? 'lp-text lp-heading' : 'lp-text');
  node.style.fontSize = `${size}px`;
  node.style.lineHeight = `${box.lineHeight ?? size}px`;
  const words = block.text.split(' ');
  const starts = breakLines(measureText(block.text, font), size, box.width);
  const offset = centreOffset(box, starts.length);
  if (offset > 0) node.style.marginTop = `${offset}px`;
  starts.forEach((start, i) => {
    const line = el('span', 'lp-line');
    line.textContent = words.slice(start, starts[i + 1] ?? words.length).join(' ');
    node.appendChild(line);
  });
  return node;
}

function imageNode(block: Block & { kind: 'image' }, images: Record<string, string>, pack: Pack, tone: SectionTone): HTMLElement {
  const markup = pictureMarkup(block.src, block.aspect, picturePalette(pack, tone), tone);
  if (markup !== undefined) {
    const holder = el('div', 'lp-picture');
    holder.style.width = '100%';
    holder.style.height = '100%';
    holder.innerHTML = markup;
    return holder;
  }
  const img = document.createElement('img');
  img.className = 'lp-image';
  img.src = images[block.src] ?? block.src;
  img.alt = block.alt ?? '';
  return img;
}

function compositeNodes(box: PlacedBox, block: CompositeBlock, node: HTMLElement, fonts: PageFonts): void {
  const size = box.fontSize ?? 16;
  const L = box.lineHeight ?? size;
  node.classList.add('lp-composite', `lp-kind-${block.kind}`);
  node.style.fontSize = `${size}px`;
  node.style.lineHeight = `${L}px`;
  for (const mark of compositeMarks(block, size, L, box.width, box.height, fonts, box.centre === true)) {
    const span = el('span', `lc ${mark.cls}`);
    Object.assign(span.style, markStyle(mark));
    if (mark.text !== undefined && mark.cls.includes('lc-banner-track')) span.appendChild(el('span', 'lc-banner-run')).textContent = mark.text;
    else if (mark.text !== undefined) span.textContent = mark.text;
    if (mark.tip !== undefined) span.title = mark.tip;
    node.appendChild(span);
  }
}

/** Full-width bands behind the coloured sections (sections.ts). */
function bandNodes(data: ExportedPage, boxes: readonly PlacedBox[], keys: ReadonlyMap<string, string>): HTMLElement[] {
  return sectionBands(boxes, keys, data.tones, PAGE_PADDING).map((band) => {
    const node = el('div', `lp-band lp-tone-${band.tone}`, { top: PAGE_PADDING + band.top, height: band.height });
    node.dataset.tone = band.tone;
    return node;
  });
}

/** Called for each drawn box, to make its marks work (live.ts). */
export type Decorate = (node: HTMLElement, block: Block) => void;

export function render(data: ExportedPage, root: HTMLElement, blocks: ReadonlyMap<string, Block>, decorate?: Decorate): void {
  const w = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(document.documentElement.clientWidth)));
  const placement = placeLayout(data.layout, blocks, data, w);
  const keys = new Map(Object.entries(data.sections ?? {}));
  const content = el('div', 'lp-content', { top: PAGE_PADDING });
  const pack = packById(data.theme);
  const fonts: PageFonts = packPageFonts(pack);
  for (const box of placement.boxes) {
    const block = blocks.get(box.id);
    if (!block) continue;
    const tone = data.tones?.[keys.get(box.id) ?? ''] ?? 'background';
    const node = el('div', tone !== 'background' ? `lp-box lp-tone-${tone}` : 'lp-box', block.kind === 'image' ? drawnRect(box) : { left: box.x, top: box.y, width: box.width, height: box.height });
    const clip = slantClip(box);
    if (clip !== undefined) node.style.clipPath = clip;
    if (box.drawn) node.classList.add('lp-bleed');
    if (tone !== 'background') node.dataset.tone = tone;
    node.dataset.block = box.id;
    node.dataset.kind = block.kind;
    if (block.kind === 'image') node.appendChild(imageNode(block, data.images, pack, tone));
    else if (block.kind === 'text' || block.kind === 'heading') node.appendChild(textNode(box, block, block.kind === 'heading' ? fonts.display : fonts.body));
    else compositeNodes(box, block, node, fonts);
    decorate?.(node, block);
    content.appendChild(node);
  }
  root.style.width = `${w}px`;
  root.style.height = `${placement.height + 2 * PAGE_PADDING}px`;
  root.dataset.width = String(w);
  root.dataset.theme = pack.id;
  root.replaceChildren(...bandNodes(data, placement.boxes, keys), content);
}
