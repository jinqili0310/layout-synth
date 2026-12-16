/**
 * The "Back to top" button of a previewed or downloaded page (model/backToTop.ts, docs/editor/site.md). It is fixed
 * one page margin in from a bottom corner, shows once the visitor has scrolled past one screen, and is lifted above
 * the footer and the bag when they come under it. Pressing it scrolls to the top (at once when the visitor asks for
 * less motion) and moves the keyboard to the top of the page: the menu bar's brand link, else the page itself.
 */
import type { TierData } from '@layout-synth/layout';
import { BACK_TO_TOP_LABEL, BACK_TO_TOP_TEXT, cornerOf, liftedBottom, topButtonMetrics, topButtonShown, type BackToTop, type TopButtonMetrics } from '../model/backToTop';

const ICON = '<svg class="lp-top-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The button's markup and size, shared with the editor's marker of where it sits (BackToTopMarker.tsx). */
export function topButtonHtml(setting: BackToTop): string {
  return setting.style === 'label' ? `${ICON}<span class="lp-top-text">${BACK_TO_TOP_TEXT}</span>` : ICON;
}

export function topButtonVars(m: TopButtonMetrics): Record<string, string> {
  return { '--lp-top-height': `${m.height}px`, '--lp-top-size': `${m.fontSize}px`, '--lp-top-line': `${m.lineHeight}px` };
}

export class TopButton {
  readonly element = document.createElement('button');
  private setting: BackToTop | undefined;
  private metrics: TopButtonMetrics | undefined;

  /** `chrome` is the bag's layer (cart.ts): the button keeps clear of its bag and is inert while its drawer is open. */
  constructor(private readonly root: HTMLElement, private readonly chrome: HTMLElement) {
    const el = this.element;
    el.type = 'button';
    el.className = 'lp-top';
    el.setAttribute('aria-label', BACK_TO_TOP_LABEL);
    el.hidden = true;
    el.addEventListener('click', () => this.toTop());
    window.addEventListener('scroll', () => this.place(), { passive: true });
  }

  /** After each drawing of the page: the site's setting and the scale's tier at the window's width. */
  update(setting: BackToTop | undefined, tier: TierData): void {
    const el = this.element;
    const same = this.setting?.style === setting?.style;
    this.setting = setting;
    el.hidden = setting === undefined;
    if (!setting) return;
    const m = topButtonMetrics(tier);
    this.metrics = m;
    el.dataset.style = setting.style;
    el.dataset.corner = cornerOf(setting);
    if (!same || el.childElementCount === 0) el.innerHTML = topButtonHtml(setting);
    for (const [name, value] of Object.entries(topButtonVars(m))) el.style.setProperty(name, value);
    el.style.left = cornerOf(setting) === 'left' ? `${m.inset}px` : '';
    el.style.right = cornerOf(setting) === 'right' ? `${m.inset}px` : '';
    this.place();
  }

  /** Shown or hidden for the scroll position, and lifted over what has come under it. */
  place(): void {
    const { setting, metrics } = this;
    if (!setting || !metrics) return;
    const h = window.innerHeight;
    this.element.classList.toggle('lp-top-shown', topButtonShown(window.scrollY, h));
    this.element.inert = this.chrome.classList.contains('lp-open');
    const tops = Array.from(this.root.querySelectorAll('[data-kind="footer"]'), (n) => n.getBoundingClientRect().top);
    const bag = this.chrome.querySelector<HTMLElement>('.lp-bag');
    if (bag && !bag.hidden && cornerOf(setting) === 'right') tops.push(bag.getBoundingClientRect().top);
    this.element.style.bottom = `${liftedBottom(metrics, h, tops)}px`;
  }

  private toTop(): void {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    const first = this.root.querySelector<HTMLElement>('[data-kind]');
    const brand = first?.dataset.kind === 'menu' ? first.querySelector<HTMLElement>('.lc-brand') : null;
    if (brand) {
      brand.focus({ preventScroll: true });
      return;
    }
    this.root.tabIndex = -1;
    this.root.focus({ preventScroll: true });
  }
}
