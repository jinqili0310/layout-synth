/**
 * What the canvas shows while a block is moved (useBlockMove.ts) or something is dragged onto it (useCanvasDrop.ts):
 * the block being moved, dimmed in place, and its outline under the pointer at the grab offset; a legal target (a blue line above or below a block, or, beside a block,
 * the row's grid with the snapped split and a ghost where the block would sit) with a label by the pointer; or,
 * where nothing may go, only the reason. From the start of a move every legal target is drawn faintly
 * (TargetMap.tsx), and once the pointer has rested on one, the solved page the drop gives is drawn as faint
 * boxes (useMovePreview.ts). After a drop the cues settle; after an illegal drop the block flies back.
 */
import type { CSSProperties } from 'react';
import { besideCues } from '../model/dropContext';
import type { DropVerdict, LegalTarget, SectionArea } from '../model/dropJudge';
import type { Placement } from '../model/geometry';
import { PAGE_PADDING } from '../export/types';
import { DragCues } from './DragCues';
import { InsertLine, screenRect } from './SelectionChrome';
import type { DragView } from './useCanvasDrop';
import type { MoveAfter } from './useBlockMove';
import type { PreviewBoxes } from './useMovePreview';
import { TargetMap, type TargetMapProps } from './TargetMap';

export interface MoveLayerProps {
  placement: Placement;
  scale: number;
  heuristicKey: string;
  view: (DragView & { id?: string; hint?: boolean; offset?: { dx: number; dy: number }; targets?: readonly LegalTarget[]; sections?: readonly SectionArea[] }) | undefined;
  after: MoveAfter | undefined;
  preview?: PreviewBoxes;
  range?: TargetMapProps['range'];
}

function Preview({ preview, subject, scale }: { preview: PreviewBoxes; subject: string | undefined; scale: number }) {
  const { boxes } = preview;
  const ghost = boxes.find((b) => b.id === subject);
  return (
    <div className="move-preview" data-testid="move-preview" data-key={preview.key} data-ms={preview.ms}>
      {boxes.map((b) => (
        <i key={b.id} className="preview-box" data-testid="preview-box" data-id={b.id} data-x={b.x} data-y={b.y} data-w={b.width} data-h={b.height} style={screenRect(b, scale, PAGE_PADDING)} />
      ))}
      {ghost && <div className="preview-ghost" data-testid="preview-ghost" data-x={ghost.x} data-y={ghost.y} data-w={ghost.width} data-h={ghost.height} style={screenRect(ghost, scale, PAGE_PADDING)} />}
    </div>
  );
}

function verdictData(verdict: DropVerdict): Record<string, string | undefined> {
  if (verdict.kind === 'blocked') return { 'data-verdict': 'blocked', 'data-reason': verdict.reason };
  const t = verdict.target;
  return { 'data-verdict': t.side ? 'beside' : t.where, 'data-target': t.id, 'data-side': t.side };
}

function Cues({ placement, scale, heuristicKey, view, settling }: Omit<MoveLayerProps, 'view' | 'after'> & { view: NonNullable<MoveLayerProps['view']>; settling: boolean }) {
  const { verdict } = view;
  const origin = { x: 0, y: -PAGE_PADDING };
  const label = { ...view.pointer, hint: view.hint === true };
  const common = { frame: placement.frame, scale, origin, settling };
  if (verdict.kind === 'blocked') return <DragCues {...common} label={{ ...label, text: verdict.reason, blocked: true }} />;
  const cues = besideCues(placement, heuristicKey, verdict.target);
  const box = placement.boxes.find((b) => b.id === verdict.target.id);
  return (
    <>
      {!cues && box && !settling && <InsertLine rect={screenRect(box, scale, PAGE_PADDING)} where={verdict.target.where} testId="drop-line" />}
      <DragCues {...common} {...cues} label={{ ...label, text: verdict.label }} />
    </>
  );
}

export function MoveLayer(props: MoveLayerProps) {
  const { placement, scale, view, after } = props;
  const source = view?.id !== undefined ? placement.boxes.find((b) => b.id === view.id) : undefined;
  const back = after?.kind === 'back' ? placement.boxes.find((b) => b.id === after.id) : undefined;
  const settle = after?.kind === 'settle' ? after.view : undefined;
  const shown = view ?? settle;
  if (!shown && !back) return null;
  return (
    <div className="move-layer" data-testid="move-layer" data-state={view ? 'dragging' : back ? 'back' : 'settling'} {...(shown ? verdictData(shown.verdict) : {})}>
      {source && <div className="move-source" data-testid="move-source" style={screenRect(source, scale, PAGE_PADDING)} />}
      {source && view?.offset && (
        <div
          className={view.verdict.kind === 'drop' ? 'move-lift' : 'move-lift blocked'} data-testid="move-lift" data-dx={view.offset.dx} data-dy={view.offset.dy}
          style={{ ...screenRect(source, scale, PAGE_PADDING), transform: `translate(${view.offset.dx}px, ${view.offset.dy}px)` }}
        />
      )}
      {view?.targets && (
        <TargetMap
          frame={placement.frame} scale={scale} pad={PAGE_PADDING} targets={view.targets} sections={view.sections ?? []} boxes={placement.boxes} range={props.range}
          active={view.verdict.kind === 'drop' ? view.verdict.key : undefined}
        />
      )}
      {view && props.preview && view.verdict.kind === 'drop' && view.verdict.key === props.preview.key && <Preview preview={props.preview} subject={view.id} scale={scale} />}
      {shown && <Cues placement={placement} scale={scale} heuristicKey={props.heuristicKey} view={shown} settling={!view} />}
      {back && after?.kind === 'back' && (
        <div key={after.n} className="snap-back" data-testid="snap-back" style={{ ...screenRect(back, scale, PAGE_PADDING), '--dx': `${after.dx}px`, '--dy': `${after.dy}px` } as CSSProperties} />
      )}
    </div>
  );
}
