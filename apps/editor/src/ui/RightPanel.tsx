/** The right panel: Add (the palette), Block (the selected block) and Style (the page's grid). */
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
    <aside className="rightpanel" id="rightpanel" data-testid="right-panel">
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
