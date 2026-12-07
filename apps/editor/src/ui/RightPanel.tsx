/** The right panel: Add (the palette), Block (the selected block) and Style (the page's type scale). */
import { HEURISTIC_CHOICES } from '../model/doc';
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

export function StyleTab({ heuristicKey, onHeuristic }: { heuristicKey: string; onHeuristic(key: string): void }) {
  return (
    <div className="tab-body" data-testid="style-tab">
      <label className="field-label">
        Type scale
        <select className="input" aria-label="Type scale" data-testid="heuristic" value={heuristicKey} onChange={(e) => onHeuristic(e.target.value)}>
          {HEURISTIC_CHOICES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </label>
      <p className="muted">The ratio between heading sizes. The solver picks sizes, columns and rows from it at every width.</p>
    </div>
  );
}
