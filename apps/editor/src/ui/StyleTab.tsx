/**
 * The Style tab: Look cards (LookCards.tsx), then the Grid section (docs/editor/grid.md): one card per proportion, each with a two-column split drawn
 * from its real ratio; Tight / Normal / Roomy spacing; and a live summary of the grid at the current width.
 */
import type { ReactNode } from 'react';
import { presetFor, type Composition, type Density, type SpacingRole, type WidthFrame } from '@layout-synth/layout';
import { heuristicFromKey } from '../model/doc';
import { DENSITY_CHOICES, PROPORTIONS, gridSummary, hintsApply, narrowShare } from '../model/grid';
import { presetOf, type Steps } from '../model/spacing';
import { LookCards } from './LookCards';
import { SpacingLadder, type SpacingLadderProps } from './SpacingLadder';

export interface StyleTabProps {
  heuristicKey: string;
  /** The page's step per spacing role; Tight / Normal / Roomy are all four at -1 / 0 / +1, anything else is custom. */
  steps: Steps;
  selectedRole: SpacingRole | undefined;
  refused: SpacingLadderProps['refused'];
  onStep(role: SpacingRole, delta: number): void;
  /** The frame the layout uses at the current width (absent until the first solve). */
  frame: WidthFrame | undefined;
  onHeuristic(key: string): void;
  onDensity(density: Density): void;
  composition: Composition;
  onComposition(composition: Composition): void;
  packId: string;
  onPack(id: string): void;
  /** The site's settings (SitePanel.tsx). */
  site?: ReactNode;
}

/** A two-column split at the narrow share 1 / (1 + r), big column first. */
function SplitDiagram({ share }: { share: number }) {
  const gap = 4;
  const wide = Math.round((60 - gap) * (1 - share));
  return (
    <svg className="split-diagram" width="60" height="36" viewBox="0 0 60 36" aria-hidden="true">
      <rect x="0" y="0" width={wide} height="36" rx="3" />
      <rect x={wide + gap} y="0" width={60 - gap - wide} height="36" rx="3" className="narrow" />
    </svg>
  );
}

/** The type scale's sizes on wide screens, each drawn at its real size. */
function ScaleSample({ heuristicKey }: { heuristicKey: string }) {
  const tiers = presetFor(heuristicFromKey(heuristicKey)).tiers;
  const tier = tiers[tiers.length - 1];
  if (tier === undefined) return null;
  const steps = [...tier.headingSizes.map((size, i) => ({ size, name: ['Title', 'Heading', 'Small heading'][i] ?? 'Heading' })), { size: tier.textSize, name: 'Text' }];
  return (
    <figure className="scale-sample" data-testid="scale-sample" aria-label="Sizes on wide screens">
      <div className="scale-glyphs" aria-hidden="true">
        {steps.map((s) => <span key={s.name} style={{ fontSize: s.size }}>Aa</span>)}
      </div>
      <figcaption className="hint">{steps.map((s) => `${s.name} ${s.size}`).join(' · ')} px on wide screens</figcaption>
    </figure>
  );
}

function ProportionCards({ heuristicKey, onHeuristic }: Pick<StyleTabProps, 'heuristicKey' | 'onHeuristic'>) {
  return (
    <div className="proportions" role="radiogroup" aria-label="Proportion">
      {PROPORTIONS.map((p) => (
        <button
          key={p.key} type="button" role="radio" aria-checked={p.key === heuristicKey} data-testid={`proportion-${p.key}`}
          className={p.key === heuristicKey ? 'proportion on' : 'proportion'} onClick={() => onHeuristic(p.key)}
        >
          <SplitDiagram share={narrowShare(p.key)} />
          <span className="proportion-text">
            <span className="proportion-name">{p.name}<span className="proportion-ratio">{p.ratio}</span></span>
            <span className="proportion-desc">{p.description}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

const COMPOSITIONS: readonly { key: Composition; label: string; description: string }[] = [
  { key: 'calm', label: 'Calm', description: 'Blocks line up at the top. Only blocks you put beside another are centred against it.' },
  { key: 'lively', label: 'Lively', description: 'Text beside a picture is centred against it.' },
  { key: 'daring', label: 'Daring', description: 'Rows are centred where they need it, and pictures run to the page edge and are cut on a slant.' },
];

function CompositionControl({ composition, onComposition }: Pick<StyleTabProps, 'composition' | 'onComposition'>) {
  const chosen = COMPOSITIONS.find((c) => c.key === composition);
  return (
    <>
      <div className="segmented" role="radiogroup" aria-label="Composition">
        {COMPOSITIONS.map((c) => (
          <button key={c.key} type="button" role="radio" aria-checked={c.key === composition} data-testid={`composition-${c.key}`} className={c.key === composition ? 'seg on' : 'seg'} onClick={() => onComposition(c.key)}>
            {c.label}
          </button>
        ))}
      </div>
      <p className="section-help">{chosen?.description} On phones blocks stack as always.</p>
    </>
  );
}

function DensityControl({ steps, onDensity }: Pick<StyleTabProps, 'steps' | 'onDensity'>) {
  const density = presetOf(steps);
  const chosen = DENSITY_CHOICES.find((d) => d.key === density);
  return (
    <>
      <div className="segmented" role="radiogroup" aria-label="Spacing">
        {DENSITY_CHOICES.map((d) => (
          <button key={d.key} type="button" role="radio" aria-checked={d.key === density} data-testid={`density-${d.key}`} className={d.key === density ? 'seg on' : 'seg'} onClick={() => onDensity(d.key)}>
            {d.label}
          </button>
        ))}
      </div>
      {density === 'custom' && <span className="seg-custom" data-testid="density-custom">Custom</span>}
      <p className="section-help">{chosen ? chosen.description : 'Your own steps: drag a gap on the page, or use the buttons below.'}</p>
    </>
  );
}

export function StyleTab(props: StyleTabProps) {
  const { frame } = props;
  return (
    <div className="tab-body" data-testid="style-tab">
      <LookCards packId={props.packId} onPack={props.onPack} />
      {props.site}
      <section className="block-section">
        <h3 className="section-title">Proportion</h3>
        <p className="section-help">One ratio sets the column splits, the type sizes and the spacing.</p>
        <ProportionCards heuristicKey={props.heuristicKey} onHeuristic={props.onHeuristic} />
      </section>
      <section className="block-section">
        <h3 className="section-title">Composition</h3>
        <CompositionControl composition={props.composition} onComposition={props.onComposition} />
      </section>
      <section className="block-section">
        <h3 className="section-title">Spacing</h3>
        <DensityControl steps={props.steps} onDensity={props.onDensity} />
        {frame && (
          <SpacingLadder heuristic={heuristicFromKey(props.heuristicKey)} steps={props.steps} tier={frame.tier} width={frame.w} selectedRole={props.selectedRole} refused={props.refused} onStep={props.onStep} />
        )}
      </section>
      {frame && (
        <p className="grid-summary" data-testid="grid-summary" data-columns={frame.tier.columns} data-gutter={frame.tier.gutter} data-row-gap={frame.tier.rowGap} data-section-gap={frame.tier.sectionGap}>
          {`${gridSummary(frame)} at ${frame.w} px.`}
          {!hintsApply(frame) && ' Widths you drag apply on wider screens.'}
        </p>
      )}
      <ScaleSample heuristicKey={props.heuristicKey} />
    </div>
  );
}
