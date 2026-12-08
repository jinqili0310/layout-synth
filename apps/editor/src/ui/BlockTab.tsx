/** The Block tab: the selected block's kind, text or picture, width limits, why it is not shown, and actions. */
import { isTypedBlock, type DocBlock } from '../model/doc';
import { withoutUndefined } from '../model/edits';
import { setBeside, setSpan, SPAN_COLUMNS } from '../model/hints';
import { blockName, kindLabel } from '../model/labels';
import { CompositeFields } from './CompositeFields';
import { Icon } from './icons';
import { ImageFields } from './ImageFields';
import type { BlockEdits } from './useEditing';

export interface BlockTabProps {
  block: DocBlock | undefined;
  problem: { empty: boolean; message: string } | undefined;
  edits: BlockEdits;
}

const KIND_LABEL: Readonly<Record<string, string>> = { text: 'Text', h1: 'Title', h2: 'Heading', h3: 'Small heading', image: 'Image' };

function kindOf(block: DocBlock): string {
  return block.kind === 'heading' ? `h${block.level}` : block.kind;
}

function convert(block: DocBlock, kind: string): DocBlock {
  if (!isTypedBlock(block)) return block;
  const { id, text } = block;
  if (kind === 'text') {
    const old = block.kind === 'text' ? block : undefined;
    return withoutUndefined({ id, kind: 'text', text, minWidth: old?.minWidth, maxWidth: old?.maxWidth, beside: old?.beside, span: old?.span });
  }
  return { id, kind: 'heading', level: kind === 'h1' ? 1 : kind === 'h2' ? 2 : 3, text };
}

function widthValue(raw: string): number | undefined {
  return raw.trim() === '' ? undefined : Number(raw);
}

function WidthLimits({ block, onChange }: { block: DocBlock; onChange(block: DocBlock): void }) {
  if (block.kind !== 'text' && block.kind !== 'image') return null;
  const set = (key: 'minWidth' | 'maxWidth', raw: string): void => onChange(withoutUndefined({ ...block, [key]: widthValue(raw) }));
  return (
    <fieldset className="fieldset">
      <legend>Width limits</legend>
      <div className="field-row small">
        <label>Min <input className="input num" type="number" aria-label="Minimum width" placeholder="0–224" value={block.minWidth ?? ''} onChange={(e) => set('minWidth', e.target.value)} /> px</label>
        <label>Max <input className="input num" type="number" aria-label="Maximum width" placeholder="≥ 720" value={block.maxWidth ?? ''} onChange={(e) => set('maxWidth', e.target.value)} /> px</label>
      </div>
    </fieldset>
  );
}

const SPANS = Array.from({ length: SPAN_COLUMNS }, (_, i) => i + 1);

/** Layout hints (SPEC 2.6): the solver tries to honour them on wide pages, and still decides. */
function LayoutHints({ block, onChange }: { block: DocBlock; onChange(block: DocBlock): void }) {
  if (block.kind === 'heading') return null;
  return (
    <fieldset className="fieldset layout-hints" data-testid="layout-hints">
      <legend>Layout</legend>
      <label className="check-row">
        <input type="checkbox" data-testid="hint-beside" checked={block.beside === true} onChange={(e) => onChange(setBeside(block, e.target.checked))} />
        Sit beside the block before
      </label>
      <label className="field-label">
        Preferred width
        <select className="input" aria-label="Preferred width" data-testid="hint-span" value={block.span ?? ''} onChange={(e) => onChange(setSpan(block, e.target.value === '' ? undefined : Number(e.target.value)))}>
          <option value="">Automatic</option>
          {SPANS.map((n) => <option key={n} value={n}>{`${n} of 12`}</option>)}
        </select>
      </label>
      <p className="muted">On wide screens the layout tries to follow these; on phones every block takes the full width.</p>
    </fieldset>
  );
}

function BlockFields({ block, edits }: { block: DocBlock; edits: BlockEdits }) {
  if (block.kind === 'image') return <ImageFields key={block.id} block={block} onChange={edits.change} />;
  if (!isTypedBlock(block)) return <CompositeFields block={block} onChange={edits.change} />;
  return (
    <label className="field-label">
      Text
      <textarea className="input text-area" aria-label="Block text" rows={4} value={block.text} onChange={(e) => edits.change({ ...block, text: e.target.value })} />
    </label>
  );
}

export function BlockTab({ block, problem, edits }: BlockTabProps) {
  if (!block) return <div className="tab-body"><p className="muted empty-state">Select a block on the page to change it here.</p></div>;
  return (
    <div className="tab-body" data-testid="block-tab" data-block-id={block.id}>
      <div className="block-title ellipsis">{blockName(block)}</div>
      <label className="field-label">
        Kind
        <select className="input" aria-label="Block kind" value={kindOf(block)} disabled={!isTypedBlock(block)} onChange={(e) => edits.change(convert(block, e.target.value))}>
          {isTypedBlock(block)
            ? ['text', 'h1', 'h2', 'h3'].map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)
            : <option value={kindOf(block)}>{kindLabel(block)}</option>}
        </select>
      </label>
      <BlockFields block={block} edits={edits} />
      <WidthLimits block={block} onChange={edits.change} />
      <LayoutHints block={block} onChange={edits.change} />
      {problem && !problem.empty && <div className="problem" role="alert">{problem.message}</div>}
      {problem?.empty && <div className="hint">{problem.message}</div>}
      <div className="field-row actions">
        <button type="button" className="btn" aria-label="Move up" onClick={() => edits.move(block.id, -1)}><Icon name="up" size={14} /></button>
        <button type="button" className="btn" aria-label="Move down" onClick={() => edits.move(block.id, 1)}><Icon name="down" size={14} /></button>
        <button type="button" className="btn" onClick={() => edits.duplicate(block.id)}><Icon name="copy" size={14} />Duplicate</button>
        <button type="button" className="btn danger" onClick={() => edits.remove(block.id)}><Icon name="trash" size={14} />Delete block</button>
      </div>
    </div>
  );
}
