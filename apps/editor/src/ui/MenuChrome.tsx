/**
 * The selected menu bar's link controls on the canvas: a remove button on each link, shown on hover and on
 * keyboard focus, and a "+" after the last link to add a page (MenuList.tsx has the full list), unless no link
 * is drawn (a compact bar draws none). The links are measured where the page draws them, so the controls sit on
 * them at any zoom and when they wrap on a phone.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { removeLink } from '../model/menu';
import { menuEntries, SITE_TOP, type Site, type SitePage } from '../model/site';
import { Icon } from './icons';
import { AddLinkSelect } from './MenuList';
import type { ScreenRect } from './SelectionChrome';

export interface MenuChromeProps {
  rect: ScreenRect;
  site: Site;
  pages: readonly SitePage[];
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

type Spot = Pick<ScreenRect, 'left' | 'top' | 'width' | 'height'>;

/** Where the page draws the menu bar's brand and links, relative to the chrome's corner. */
function measure(chrome: HTMLElement): Spot[] {
  const stage = chrome.closest('.canvas-stage');
  const marks = stage?.querySelectorAll(`.lp-box[data-block="${SITE_TOP}"] .lc-brand, .lp-box[data-block="${SITE_TOP}"] .lc-link`);
  const origin = chrome.getBoundingClientRect();
  return [...(marks ?? [])].map((m) => {
    const r = m.getBoundingClientRect();
    return { left: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height };
  });
}

function same(a: readonly Spot[], b: readonly Spot[]): boolean {
  return a.length === b.length && a.every((s, i) => JSON.stringify(s) === JSON.stringify(b[i]));
}

export function MenuChrome({ rect, site, pages, onSite }: MenuChromeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const entries = menuEntries(site, pages);
  const key = entries.map((e) => `${e.page}:${e.label}`).join('|');
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = measure(el);
    setSpots((prev) => (same(prev, next) ? prev : next));
  }, [key, rect.left, rect.top, rect.width, rect.height]);
  const [brand, ...links] = spots;
  const last = links[links.length - 1] ?? brand;
  return (
    <div ref={ref} className="chrome menu-chrome" style={rect} data-testid="menu-chrome" onMouseDown={(e) => e.stopPropagation()}>
      {links.length === entries.length && entries.map((entry, i) => {
        const spot = links[i];
        return spot && (
          <span key={`${i}-${entry.page}`} className="menu-chip" style={spot} data-testid="menu-chip">
            <button type="button" className="menu-chip-remove" aria-label={`Remove ${entry.label} from the menu`} title={`Remove “${entry.label}”`} data-testid="menu-chip-remove" onClick={() => onSite((s) => removeLink(s, pages, i))}>
              <Icon name="close" size={10} />
            </button>
          </span>
        );
      })}
      {last && (links.length > 0 || entries.length === 0) && (
        <span className="menu-plus" style={{ left: last.left + last.width + 8, top: last.top + (last.height - 22) / 2 }}>
          <Icon name="plus" size={12} />
          <AddLinkSelect site={site} pages={pages} onSite={onSite} className="menu-plus-select" testId="menu-plus" label="Add a link to the menu" />
        </span>
      )}
    </div>
  );
}
