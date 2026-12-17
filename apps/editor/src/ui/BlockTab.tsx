/**
 * The Block tab: what the selected block is and is for, "Turn into…" any other kind, its content, width limits and
 * layout preferences, each with a one-line explanation, where the layout put it, why it is not shown, and actions.
 */
import { addKindOf } from '../model/convert';
import { isTypedBlock, type DocBlock } from '../model/doc';
import { withoutUndefined } from '../model/edits';
import { setBeside, setSpan, SPAN_COLUMNS } from '../model/hints';
import { blockName, paletteItem } from '../model/labels';
import { LIMITS } from '../model/limits';
import { CompositeFields } from './CompositeFields';
import { FormFields } from './FormFields';
import { Icon } from './icons';
import { ImageFields } from './ImageFields';
import { TryAnswers } from './TryAnswers';
import { TurnInto } from './TurnInto';
import type { LinkChoices } from './useButtonLinks';
import type { BlockEdits } from './useEditing';
import type { FormTry } from './useFormTry';

export interface BlockTabProps {
  block: DocBlock | undefined;
  problem: { empty: boolean; message: string } | undefined;
  /** Where the layout put the block at the current width ("At 1280 px: …"), when it is on the page. */
  geometry: string | undefined;
  edits: BlockEdits;
  /** The choices of a button's "Links to" (useButtonLinks.ts). */
  links: LinkChoices;
  /** Show all or try answers, for a form with conditions. */
  formTry: FormTry;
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
      <p className="section-help">Stops this block getting too narrow or too wide as the page changes size. Leave empty for no limit.</p>
      <div className="limit-rows">
        <label className="limit-row">
          <span>Never narrower than</span>
          <input className="input num" type="number" aria-label="Minimum width" placeholder="none" value={block.minWidth ?? ''} onChange={(e) => set('minWidth', e.target.value)} /> px
          <span className="hint">0 to {LIMITS.boxWidth.minWidthAtMost} px, so it still fits on a phone</span>
        </label>
        <label className="limit-row">
          <span>Never wider than</span>
          <input className="input num" type="number" aria-label="Maximum width" placeholder="none" value={block.maxWidth ?? ''} onChange={(e) => set('maxWidth', e.target.value)} /> px
          <span className="hint">{LIMITS.boxWidth.maxWidthAtLeast} px or more, so it can still fill a laptop column</span>
        </label>
      </div>
    </fieldset>
  );
}

const SPANS = Array.from({ length: SPAN_COLUMNS }, (_, i) => i + 1);
const SPAN_WORDS: Readonly<Record<number, string>> = { 3: 'a quarter', 4: 'a third', 6: 'half', 8: 'two thirds', 9: 'three quarters', 12: 'full width' };

function spanOption(n: number): string {
  const words = SPAN_WORDS[n];
  return `${n} of ${SPAN_COLUMNS} columns${words === undefined ? '' : ` (${words})`}`;
}

/** Layout hints (SPEC 2.6): the solver tries to honour them on wide pages, and still decides. */
function LayoutHints({ block, onChange }: { block: DocBlock; onChange(block: DocBlock): void }) {
  if (block.kind === 'heading') return null;
  return (
    <fieldset className="fieldset layout-hints" data-testid="layout-hints">
      <legend>Layout</legend>
      <p className="section-help">Wishes for wide screens. The layout follows them when it can; on phones every block takes the full width.</p>
      <label className="check-row">
        <input type="checkbox" data-testid="hint-beside" checked={block.beside === true} onChange={(e) => onChange(setBeside(block, e.target.checked))} />
        Place next to the block above (wide screens only)
      </label>
      <label className="field-label">
        Preferred width
        <select className="input" aria-label="Preferred width" data-testid="hint-span" value={block.span ?? ''} onChange={(e) => onChange(setSpan(block, e.target.value === '' ? undefined : Number(e.target.value)))}>
          <option value="">Automatic (the layout decides)</option>
          {SPANS.map((n) => <option key={n} value={n}>{spanOption(n)}</option>)}
        </select>
      </label>
      <p className="hint">Wide pages are divided into {SPAN_COLUMNS} equal columns; this is how many the block should cover.</p>
    </fieldset>
  );
}

function contentHelp(block: DocBlock): string {
  if (block.kind === 'image') return 'The picture, its shape, and how much of it may be cropped to fit.';
  if (isTypedBlock(block)) return 'What it says. You can also click the text on the page and type there.';
  return 'Each field fills one part of the block. Short words fit best.';
}

function BlockFields({ block, edits, links, formTry }: { block: DocBlock; edits: BlockEdits; links: LinkChoices; formTry: FormTry }) {
  if (block.kind === 'image') return <ImageFields key={block.id} block={block} onChange={edits.change} />;
  if (block.kind === 'form') return <><TryAnswers block={block} form={formTry} /><FormFields block={block} onChange={edits.change} onStep={edits.replace} /></>;
  if (!isTypedBlock(block)) return <CompositeFields block={block} onChange={edits.change} buttons={{ choices: links, edits: { type: edits.change, choose: edits.replace } }} />;
  return (
    <label className="field-label">
      Text
      <textarea className="input text-area" aria-label="Block text" rows={4} value={block.text} onChange={(e) => edits.change({ ...block, text: e.target.value })} />
    </label>
  );
}

function Content({ block, edits, links, formTry }: { block: DocBlock; edits: BlockEdits; links: LinkChoices; formTry: FormTry }) {
  return (
    <section className="block-section" aria-label="Content">
      <h3 className="section-title">{block.kind === 'image' ? 'Picture' : 'Content'}</h3>
      <p className="section-help">{contentHelp(block)}</p>
      <BlockFields block={block} edits={edits} links={links} formTry={formTry} />
    </section>
  );
}

export function BlockTab({ block, problem, geometry, edits, links, formTry }: BlockTabProps) {
  if (!block) return <div className="tab-body"><p className="muted empty-state">Select a block on the page to change it here.</p></div>;
  return (
    <div className="tab-body" data-testid="block-tab" data-block-id={block.id}>
      <div>
        <div className="block-title ellipsis">{blockName(block)}</div>
        <p className="block-purpose" data-testid="block-purpose">{paletteItem(addKindOf(block))?.description}</p>
      </div>
      <TurnInto block={block} onConvert={edits.convert} />
      {geometry !== undefined && <p className="geometry" data-testid="block-geometry">{geometry}</p>}
      <Content block={block} edits={edits} links={links} formTry={formTry} />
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
