/**
 * The boxes of a placement, drawn at exactly the solver's positions and sizes. Text is drawn as the model's own
 * lines; e2e/editor-text-parity.cjs checks that the browser's width of every line fits its box.
 */
import { breakLines, measureText, type Block, type MeasuredText } from '@layout-synth/layout';
import { memo, useEffect, useState } from 'react';
import { resolveImage } from '../io/localImages';
import type { PlacedBox } from '../model/geometry';

const MEASURED_CACHE = 4000;
const measured = new Map<string, MeasuredText>();

function measuredOf(text: string): MeasuredText {
  let m = measured.get(text);
  if (!m) {
    if (measured.size >= MEASURED_CACHE) measured.clear();
    m = measureText(text);
    measured.set(text, m);
  }
  return m;
}

/** The model's lines (SPEC 4.3), each drawn on a line of its own so the browser cannot break them differently. */
const Lines = memo(function Lines({ text, size, width }: { text: string; size: number; width: number }) {
  const words = text.split(' ');
  const starts = breakLines(measuredOf(text), size, width);
  return (
    <>
      {starts.map((start, i) => (
        <span className="lp-line" key={start}>{words.slice(start, starts[i + 1] ?? words.length).join(' ')}</span>
      ))}
    </>
  );
});

function TextBox({ box, block }: { box: PlacedBox; block: Block & { text: string } }) {
  const fontSize = box.fontSize ?? 16;
  const lineHeight = box.lineHeight ?? fontSize;
  const Tag = block.kind === 'heading' ? (`h${block.level}` as 'h1' | 'h2' | 'h3') : 'p';
  return (
    <div
      className="lp-box"
      data-block={box.id}
      data-kind={block.kind}
      data-line-height={lineHeight}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
    >
      <Tag
        className={block.kind === 'heading' ? 'lp-text lp-heading' : 'lp-text'}
        style={{ fontSize: `${fontSize}px`, lineHeight: `${lineHeight}px` }}
      >
        <Lines text={block.text} size={fontSize} width={box.width} />
      </Tag>
    </div>
  );
}

function ImageBox({ box, block }: { box: PlacedBox; block: Block & { kind: 'image' } }) {
  const [url, setUrl] = useState<string | undefined>(block.src.startsWith('local:') ? undefined : block.src);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let live = true;
    setMissing(false);
    resolveImage(block.src).then((resolved) => live && setUrl(resolved), () => live && setMissing(true));
    return () => {
      live = false;
    };
  }, [block.src]);
  return (
    <div className="lp-box" data-block={box.id} data-kind="image" style={{ left: box.x, top: box.y, width: box.width, height: box.height }}>
      {missing || !url
        ? <div className="lp-image-missing">{missing ? 'Image unavailable' : ''}</div>
        : <img className="lp-image" src={url} alt={block.alt ?? ''} draggable={false} onError={() => setMissing(true)} />}
    </div>
  );
}

export interface PageBoxesProps {
  boxes: readonly PlacedBox[];
  blocks: ReadonlyMap<string, Block>;
  selected: string | undefined;
  onSelect(id: string): void;
}

export const PageBoxes = memo(function PageBoxes({ boxes, blocks, selected, onSelect }: PageBoxesProps) {
  return (
    <>
      {boxes.map((box) => {
        const block = blocks.get(box.id);
        if (!block) return null;
        const node = block.kind === 'image' ? <ImageBox box={box} block={block} /> : <TextBox box={box} block={block} />;
        return (
          <div key={box.id} className={box.id === selected ? 'lp-hit lp-selected-wrap' : 'lp-hit'} onMouseDown={() => onSelect(box.id)}>
            {node}
          </div>
        );
      })}
    </>
  );
});
