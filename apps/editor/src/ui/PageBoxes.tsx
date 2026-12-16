/**
 * The boxes of a placement, drawn at exactly the solver's positions and sizes. Text is drawn as the model's own
 * lines; e2e/editor-text-parity.cjs checks that the browser's width of every line fits its box.
 */
import { breakLines, measureText, type Block, type CompositeBlock, type FontData, type MeasuredText } from '@layout-synth/layout';
import { memo, useEffect, useState, type MouseEvent, type PointerEvent } from 'react';
import { resolveImage } from '../io/localImages';
import { compositeMarks, type MarkFonts } from '../model/compositeMarks';
import { formBadges } from '../model/formMarks';
import { centreOffset, drawnRect, pictureHeight, slantClip, type PlacedBox } from '../model/geometry';
import { markStyle } from '../model/markHelpers';
import type { SectionTone } from '../model/doc';
import { PLACEHOLDER_SRC, type Placeholder } from '../model/page';
import { packPageFonts } from '../theme/fonts';
import { picturePalette, type Pack } from '../theme/packs';
import { pictureMarkup } from '../theme/pictureMarkup';

const MEASURED_CACHE = 4000;
const measured = new Map<string, MeasuredText>();

function measuredOf(text: string, font: FontData): MeasuredText {
  const key = `${font.id}\u0000${text}`;
  let m = measured.get(key);
  if (!m) {
    if (measured.size >= MEASURED_CACHE) measured.clear();
    m = measureText(text, font);
    measured.set(key, m);
  }
  return m;
}

/** The model's lines (SPEC 4.3), each drawn on a line of its own so the browser cannot break them differently. */
const Lines = memo(function Lines({ text, size, width, font }: { text: string; size: number; width: number; font: FontData }) {
  const words = text.split(' ');
  const starts = breakLines(measuredOf(text, font), size, width);
  return (
    <>
      {starts.map((start, i) => (
        <span className="lp-line" key={start}>{words.slice(start, starts[i + 1] ?? words.length).join(' ')}</span>
      ))}
    </>
  );
});

/** A centred row's offset for a text box (SPEC 5.1), or undefined at the top. */
function centred(box: PlacedBox, text: string, font: FontData): number | undefined {
  if (!box.centre) return undefined;
  const offset = centreOffset(box, breakLines(measuredOf(text, font), box.fontSize ?? 16, box.width).length);
  return offset > 0 ? offset : undefined;
}

/** Where an image box is drawn (SPEC 5.1): its bleed rect, clipped to its slant. */
function imageStyle(box: PlacedBox): Record<string, number | string> {
  const clip = slantClip(box);
  return clip === undefined ? drawnRect(box) : { ...drawnRect(box), clipPath: clip };
}

const imageClass = (box: PlacedBox, base: string): string => `${base}${box.drawn ? ' lp-bleed' : ''}${box.slant ? ' lp-slant' : ''}`;

function TextBox({ box, block, mark, font }: { box: PlacedBox; block: Block & { text: string }; mark: string; font: FontData }) {
  const fontSize = box.fontSize ?? 16;
  const lineHeight = box.lineHeight ?? fontSize;
  const Tag = block.kind === 'heading' ? (`h${block.level}` as 'h1' | 'h2' | 'h3') : 'p';
  return (
    <div
      className={`lp-box${mark}`}
      data-block={box.id}
      data-kind={block.kind}
      data-line-height={lineHeight}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
    >
      <Tag
        className={block.kind === 'heading' ? 'lp-text lp-heading' : 'lp-text'}
        style={{ fontSize: `${fontSize}px`, lineHeight: `${lineHeight}px`, marginTop: centred(box, block.text, font) }}
      >
        <Lines text={block.text} size={fontSize} width={box.width} font={font} />
      </Tag>
    </div>
  );
}

/** A generated picture (theme/pictures.ts) in its section's colours; the markup is our own, never user text. */
const PictureBox = memo(function PictureBox({ box, markup }: { box: PlacedBox; markup: string }) {
  return (
    <div className={imageClass(box, 'lp-box lp-picture')} data-block={box.id} data-kind="image" style={imageStyle(box)}
      dangerouslySetInnerHTML={{ __html: markup }} />
  );
});

/** A caption's lines under its picture, inside the image box (SPEC 5.1). */
function Caption({ box, text, font, mark }: { box: PlacedBox; text: string; font: FontData; mark: string }) {
  const fontSize = box.caption?.fontSize ?? 16;
  const lineHeight = box.caption?.lineHeight ?? fontSize;
  return (
    <figcaption
      className={`lp-caption${mark}`} data-caption={box.id} data-line-height={lineHeight}
      style={{ left: box.x, top: box.y + pictureHeight(box), width: box.width, height: box.caption?.height ?? 0, fontSize: `${fontSize}px`, lineHeight: `${lineHeight}px` }}
    >
      <Lines text={text} size={fontSize} width={box.width} font={font} />
    </figcaption>
  );
}

interface ImageBoxProps {
  box: PlacedBox;
  block: Block & { kind: 'image' };
  pack: Pack;
  tone: SectionTone;
  /** The caption's placeholder and editing marks (captionMarkOf). */
  captionMark: string;
}

function ImageBox({ box, block, pack, tone, captionMark }: ImageBoxProps) {
  const markup = pictureMarkup(block.src, block.aspect, picturePalette(pack, tone), tone);
  const picture = markup === undefined ? <FileImageBox box={box} block={block} /> : <PictureBox box={box} markup={markup} />;
  if (block.caption === undefined || !box.caption) return picture;
  return (
    <figure className="lp-figure">
      {picture}
      <Caption box={box} text={block.caption} font={packPageFonts(pack).body} mark={captionMark} />
    </figure>
  );
}

function FileImageBox({ box, block }: { box: PlacedBox; block: Block & { kind: 'image' } }) {
  const placeholder = block.src === PLACEHOLDER_SRC;
  const [url, setUrl] = useState<string | undefined>(block.src.startsWith('local:') || placeholder ? undefined : block.src);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let live = true;
    setMissing(false);
    if (placeholder) return undefined;
    resolveImage(block.src).then((resolved) => live && setUrl(resolved), () => live && setMissing(true));
    return () => {
      live = false;
    };
  }, [block.src, placeholder]);
  return (
    <div className={imageClass(box, 'lp-box')} data-block={box.id} data-kind="image" style={imageStyle(box)}>
      {missing || !url
        ? <div className={placeholder ? 'lp-image-missing lp-image-empty' : 'lp-image-missing'}>{placeholder ? 'Choose a picture' : missing ? 'Image unavailable' : ''}</div>
        : <img className="lp-image" src={url} alt={block.alt ?? ''} draggable={false} onError={() => setMissing(true)} />}
    </div>
  );
}

const LINKED = new Set(['buttons', 'hero']);

/** A button's index and tooltip: where it links to (useButtonLinks.ts), so a selected button opens for typing. */
function chipOf(block: CompositeBlock, cls: string, index: number, tips: readonly string[] | undefined): { 'data-chip'?: number; title?: string } {
  if (!LINKED.has(block.kind) || !cls.includes('lc-button')) return {};
  const tip = tips?.[index];
  return { 'data-chip': index, ...(tip ? { title: `Links to ${tip}` } : {}) };
}

/** A composite block (SPEC 2.5) drawn as its marks; it is edited in the Block tab, its buttons' labels also here. */
function CompositeBox({ box, block, mark, fonts, tips }: { box: PlacedBox; block: CompositeBlock; mark: string; fonts: MarkFonts; tips: readonly string[] | undefined }) {
  const fontSize = box.fontSize ?? 16;
  const lineHeight = box.lineHeight ?? fontSize;
  const marks = compositeMarks(block, fontSize, lineHeight, box.width, box.height, fonts, { centre: box.centre === true, grid: box.grid, inset: box.inset });
  let chips = 0;
  return (
    <div
      className={`lp-box lp-composite lp-kind-${block.kind}${mark}`}
      data-block={box.id}
      data-kind={block.kind}
      data-line-height={lineHeight}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height, fontSize: `${fontSize}px`, lineHeight: `${lineHeight}px` }}
    >
      {marks.map((m, i) => (
        <span key={i} className={`lc ${m.cls}`} style={markStyle(m)} title={m.tip} data-item={m.item} {...chipOf(block, m.cls, m.cls.includes('lc-button') ? chips++ : -1, tips)}>
          {m.cls.includes('lc-banner-track') ? <span className="lc-banner-run">{m.text}</span> : m.text}
        </span>
      ))}
      {block.kind === 'form' && formBadges(block, marks).map((b) => (
        <span key={b.entry} className="lc-when-badge" data-theme-skip="editor" data-testid="when-badge" data-entry={b.entry} style={{ top: b.top }}>{b.text}</span>
      ))}
    </div>
  );
}

export interface PageBoxesProps {
  boxes: readonly PlacedBox[];
  blocks: ReadonlyMap<string, Block>;
  placeholders: ReadonlyMap<string, Placeholder>;
  /** Images whose caption is a placeholder (page.ts). */
  captions: ReadonlyMap<string, Placeholder>;
  /** The block being typed into: a text, or the caption of an image. */
  editingId: string | undefined;
  /** Section colour of each block in a coloured section (sections.ts). */
  tones: ReadonlyMap<string, SectionTone>;
  /** The theme pack: pictures are drawn in its colours, and text in its fonts. */
  pack: Pack;
  /** Per buttons or hero block, where each button links to, in words (useButtonLinks.ts). */
  tips?: ReadonlyMap<string, readonly string[]>;
  onSelect(id: string): void;
  /** A click on a text block, a caption or a button (`chip`, its index): it opens for typing if it was already selected. */
  onEdit(id: string, chip?: number): void;
  /** A double click on a text block always opens it for typing. */
  onEditNow(id: string): void;
  /** A press that may become a move (useBlockMove.ts). */
  onGrab(e: PointerEvent<HTMLElement>, id: string): void;
}

function markOf(placeholder: Placeholder | undefined, editing: boolean): string {
  return `${placeholder ? ` lp-placeholder lp-${placeholder}` : ''}${editing ? ' lp-editing' : ''}`;
}

function captionMarkOf(placeholder: Placeholder | undefined, editing: boolean): string {
  return `${placeholder ? ` lp-caption-placeholder lp-caption-${placeholder}` : ''}${editing ? ' lp-editing' : ''}`;
}

const onCaption = (e: MouseEvent<HTMLElement>): boolean => e.target instanceof Element && e.target.closest('.lp-caption') !== null;

/** The index of the button clicked in a buttons or hero block. */
function chipAt(e: MouseEvent<HTMLElement>): number | undefined {
  const chip = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-chip]') : null;
  const n = chip ? Number(chip.dataset.chip) : NaN;
  return Number.isInteger(n) ? n : undefined;
}

export const PageBoxes = memo(function PageBoxes({ boxes, blocks, placeholders, captions, editingId, tones, pack, tips, onSelect, onEdit, onEditNow, onGrab }: PageBoxesProps) {
  const fonts = packPageFonts(pack);
  return (
    <>
      {boxes.map((box) => {
        const block = blocks.get(box.id);
        if (!block) return null;
        const mark = markOf(placeholders.get(box.id), box.id === editingId);
        const typed = block.kind === 'text' || block.kind === 'heading';
        const tone = tones.get(box.id) ?? 'background';
        const typing = (e: MouseEvent<HTMLElement>): boolean => typed || (block.kind === 'image' && onCaption(e));
        const node = block.kind === 'image' ? <ImageBox box={box} block={block} pack={pack} tone={tone} captionMark={captionMarkOf(captions.get(box.id), box.id === editingId)} />
          : typed ? <TextBox box={box} block={block} mark={mark} font={block.kind === 'heading' ? fonts.display : fonts.body} />
          : <CompositeBox box={box} block={block} mark={mark} fonts={fonts} tips={tips?.get(box.id)} />;
        return (
          <div
            key={box.id} className={tones.has(box.id) ? `lp-hit lp-tone-${tone}` : 'lp-hit'} data-tone={tones.has(box.id) ? tone : undefined}
            data-lane={box.lane} data-col={box.col} data-span={box.span}
            onPointerDown={(e) => onGrab(e, box.id)} onMouseDown={() => onSelect(box.id)}
            onClick={(e) => (typing(e) ? onEdit(box.id) : LINKED.has(block.kind) && chipAt(e) !== undefined && onEdit(box.id, chipAt(e)))} onDoubleClick={(e) => typing(e) && onEditNow(box.id)}
          >
            {node}
          </div>
        );
      })}
    </>
  );
});
