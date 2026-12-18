/** The editing layers of the canvas: the text editor inside the page, and the selection chrome over it. */
import type { ReactNode } from 'react';
import { heuristicKey, isTypedBlock, type DocBlock, type DocImage, type EditorDoc } from '../model/doc';
import type { PlacedBox, Placement } from '../model/geometry';
import { canHint, setSpan } from '../model/hints';
import type { Insertion } from '../model/insertion';
import { kindLabel } from '../model/labels';
import { SITE_FOOTER, SITE_TOP, type Site, type SitePage } from '../model/site';
import { PAGE_PADDING } from '../export/types';
import { withCaption } from '../model/captions';
import { hasButtonLinks } from '../model/buttonLinks';
import { CaptionEditor } from './CaptionEditor';
import { ChipEditor } from './ChipEditor';
import { InlineEditor, type InlineEditorProps } from './InlineEditor';
import { MenuBarEditor } from './MenuBarEditor';
import type { ResizePreview } from './liveWatch';
import type { ResizeSpec } from './ResizeHandles';
import { InsertLine, screenRect, SelectionChrome } from './SelectionChrome';
import type { Editing } from './useEditing';

export interface LayersInput {
  placement: Placement | undefined;
  scale: number;
  doc: EditorDoc;
  editing: Editing;
  onSettings(): void;
  onPlus(insertion: Insertion): void;
  onSlash(id: string): void;
  /** The site, for the menu bar's link controls. */
  site: { site: Site; pages: readonly SitePage[]; updateSite(update: (site: Site) => Site, coalesce?: string): void };
  /** Draws a resize of block `id` live (liveWatch.ts). */
  liveResize?(id: string): ResizePreview;
}

type EditorBox = InlineEditorProps['box'];

/** Where to type into a block the solver has not placed yet: under the block before it. */
function fallbackBox(placement: Placement, doc: EditorDoc, id: string, byId: ReadonlyMap<string, PlacedBox>): EditorBox {
  const index = doc.blocks.findIndex((b) => b.id === id);
  const line = placement.frame.tier.textLineHeight;
  for (let i = index - 1; i >= 0; i--) {
    const prev = byId.get(doc.blocks[i]?.id ?? '');
    if (prev) return { x: prev.x, y: prev.y + prev.height + placement.frame.tier.rowGap, width: prev.width, height: line, fontSize: 16, lineHeight: line };
  }
  const left = placement.frame.left[0] ?? 0;
  const right = placement.frame.right[placement.frame.right.length - 1] ?? placement.w;
  return { x: left, y: 0, width: right - left, height: line, fontSize: 16, lineHeight: line };
}

function captionLayer(input: LayersInput, block: DocImage, box: PlacedBox | undefined): ReactNode {
  const { editing } = input;
  if (!box || block.caption === undefined) return null;
  return (
    <CaptionEditor
      key={block.id}
      block={block}
      box={box}
      onText={(text) => editing.edits.change(withCaption(block, text))}
      onDone={() => editing.edit(undefined)}
    />
  );
}

function editorLayer(input: LayersInput, byId: ReadonlyMap<string, PlacedBox>): ReactNode {
  const { placement, doc, editing } = input;
  const block = doc.blocks.find((b) => b.id === editing.editingId);
  if (block?.kind === 'image') return captionLayer(input, block, byId.get(block.id));
  const chipBox = block && byId.get(block.id);
  if (hasButtonLinks(block) && chipBox && editing.chip !== undefined) {
    return <ChipEditor key={`${block.id}:${editing.chip}`} block={block} box={chipBox} chip={editing.chip} onChange={editing.edits.change} onDone={() => editing.edit(undefined)} />;
  }
  if (!placement || !isTypedBlock(block)) return null;
  const box = byId.get(block.id) ?? fallbackBox(placement, doc, block.id, byId);
  const { edits } = editing;
  return (
    <InlineEditor
      key={block.id}
      block={block}
      box={box}
      onText={(text) => edits.change({ ...block, text })}
      onEnter={() => edits.insertAfter(block.id, 'text')}
      onRemove={() => edits.remove(block.id, true)}
      onSlash={() => input.onSlash(block.id)}
      onMove={(delta) => edits.move(block.id, delta)}
      onDone={() => editing.edit(undefined)}
    />
  );
}

function resizeSpec(input: LayersInput, placement: Placement, box: PlacedBox, onResize: (span: number) => void): ResizeSpec {
  const band = placement.bands.find((b) => b.y === box.y);
  return {
    box, frame: placement.frame, lane: band?.lane ?? 'full', row: { y: box.y, height: band?.height ?? box.height },
    heuristicKey: heuristicKey(input.doc.heuristic), scale: input.scale, onResize, live: input.liveResize?.(box.id),
  };
}

/** "Add caption" on a selected image: an empty caption, open for typing (one undo step with what is typed). */
function addCaption(editing: Editing, block: DocImage): void {
  editing.edits.change(withCaption(block, ''));
  editing.edit(block.id);
}

function chromeLayer(input: LayersInput, byId: ReadonlyMap<string, PlacedBox>, selected: DocBlock | undefined): ReactNode {
  const { scale, editing, placement } = input;
  const box = selected && byId.get(selected.id);
  const anchor = editing.insertion ?? (selected ? { id: selected.id, where: 'after' as const } : undefined);
  const anchorBox = anchor && byId.get(anchor.id);
  return (
    <>
      {selected && box && (
        <SelectionChrome
          rect={screenRect(box, scale, PAGE_PADDING)}
          id={selected.id}
          label={kindLabel(selected)}
          onSettings={input.onSettings}
          onDuplicate={() => editing.edits.duplicate(selected.id)}
          onDelete={() => editing.edits.remove(selected.id)}
          onMove={(delta) => editing.edits.move(selected.id, delta)}
          onPlus={(where, beside) => input.onPlus(beside ? { id: selected.id, where, beside } : { id: selected.id, where })}
          resize={placement && canHint(selected) ? resizeSpec(input, placement, box, (span) => editing.edits.change(setSpan(selected, span))) : undefined}
          shared={selected.id === SITE_TOP ? 'top' : selected.id === SITE_FOOTER ? 'footer' : undefined}
          onAddCaption={selected.kind === 'image' && selected.caption === undefined ? () => addCaption(editing, selected) : undefined}
        />
      )}
      {selected?.id === SITE_TOP && box && <MenuBarEditor rect={screenRect(box, scale, PAGE_PADDING)} site={input.site.site} pages={input.site.pages} onSite={input.site.updateSite} />}
      {anchor && anchorBox && <InsertLine rect={screenRect(anchorBox, scale, PAGE_PADDING)} where={anchor.where} beside={anchor.beside === true} testId="insert-line" />}
    </>
  );
}

export function canvasLayers(input: LayersInput, byId: ReadonlyMap<string, PlacedBox>): { pageLayer: ReactNode; screenLayer: ReactNode } {
  const selected = input.doc.blocks.find((b) => b.id === input.editing.selectedId);
  return { pageLayer: editorLayer(input, byId), screenLayer: chromeLayer(input, byId, selected) };
}
