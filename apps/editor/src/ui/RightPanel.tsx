/** The right panel: Add (the palette), Block (the selected block) and Style (the page's type scale). */
import { presetFor } from '@layout-synth/layout';
import { HEURISTIC_CHOICES, heuristicFromKey } from '../model/doc';
import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

export type PanelTab = 'add' | 'block' | 'style';

const TABS: readonly { id: PanelTab; label: string; icon: IconName }[] = [
  { id: 'add', label: 'Add', icon: 'plus' },
  { id: 'block', label: 'Block', icon: 'settings' },
  { id: 'style', label: 'Style', icon: 'text' },
];

export interface RightPanelProps {
  tab: PanelTab;
  onTab(tab: PanelTab): void;
  children: ReactNode;
}

export function RightPanel({ tab, onTab, children }: RightPanelProps) {
  return (
    <aside className="rightpanel" data-testid="right-panel">
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'tab on' : 'tab'} data-testid={`tab-${t.id}`} onClick={() => onTab(t.id)}>
            <Icon name={t.icon} size={14} />{t.label}
          </button>
        ))}
      </div>
      <div className="tab-scroll">{children}</div>
    </aside>
  );
}

/** What each type scale feels like, in a line a non-designer can use to choose. */
const SCALE_HELP: Readonly<Record<string, string>> = {
  golden: 'Big, dramatic steps (each size about 1.6× the next). Bold landing pages and portfolios.',
  'minor-third': 'Gentle steps (1.2×). Calm and compact; good for long reading and dense pages.',
  'major-third': 'Moderate steps (1.25×). An all-round choice for most sites.',
  'perfect-fourth': 'Clear steps (1.33×). Headings stand out while text stays the focus.',
  'augmented-fourth': 'Strong steps (1.41×). Confident headings for marketing pages.',
  'perfect-fifth': 'Large steps (1.5×). Striking titles with few words.',
};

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

export function StyleTab({ heuristicKey, onHeuristic }: { heuristicKey: string; onHeuristic(key: string): void }) {
  return (
    <div className="tab-body" data-testid="style-tab">
      <label className="field-label">
        Type scale
        <select className="input" aria-label="Type scale" data-testid="heuristic" value={heuristicKey} onChange={(e) => onHeuristic(e.target.value)}>
          {HEURISTIC_CHOICES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </label>
      <p className="section-help" data-testid="scale-help">{SCALE_HELP[heuristicKey]}</p>
      <ScaleSample heuristicKey={heuristicKey} />
      <p className="muted">How much bigger each heading is than the one below it. The layout picks sizes, columns and rows from it at every width.</p>
    </div>
  );
}
