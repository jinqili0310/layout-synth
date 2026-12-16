/**
 * A visitor's site (docs/editor/preview.md). In Preview every page of the site is in the document, and a link shows
 * its page here, with its own Back and Forward, so the editor's own history is not touched; the state goes to the
 * Preview bar around the frame. A downloaded page has only itself: its links open the sibling files.
 */
import type { Block } from '@layout-synth/layout';
import { Cart } from './cart';
import { reflow } from './flip';
import { blockMap, PageForms } from './formRuntime';
import { liveDecorate, type LiveActions } from './live';
import { closeNavMenus } from './liveNavbar';
import { render } from './render';
import { packById } from '../theme/packs';
import { TopButton } from './topButton';
import type { Target } from './targets';
import type { ExportedPage, SiteBundle } from './types';

/** What the frame tells the Preview bar, and what the bar asks of it. */
export interface SiteState {
  source: 'lp-site';
  type: 'state';
  page: string;
  title: string;
  canBack: boolean;
  canForward: boolean;
  count: number;
}
export type SiteEvent = SiteState | { source: 'lp-site'; type: 'escape' };
export interface HostCommand {
  source: 'lp-host';
  type: 'back' | 'forward';
}

interface Shown {
  data: ExportedPage;
  blocks: Map<string, Block>;
  options: Map<string, number>;
  forms: PageForms;
}

/** What a page drew and what its forms sent, for checks of the working page (e2e). */
declare global {
  interface Window {
    lpDrawn?: { page: unknown; layout: unknown };
    lpSent?: { block: string; answers: Record<string, string | readonly string[]> }[];
  }
}

export class Site {
  private readonly pages = new Map<string, ExportedPage>();
  private readonly options = new Map<string, Map<string, number>>();
  private readonly forms = new Map<string, PageForms>();
  private readonly history: string[] = [];
  private at = -1;
  private shown: Shown | undefined;
  private readonly cart: Cart;
  private readonly top: TopButton;
  private readonly framed = window.parent !== window;

  constructor(private readonly root: HTMLElement, start: ExportedPage, private readonly bundle: SiteBundle | undefined) {
    for (const page of [start, ...(bundle?.pages ?? [])]) if (page.live) this.pages.set(page.live.id, page);
    this.cart = new Cart({ page: root, checkout: () => this.end(), changed: () => this.post() });
    this.top = new TopButton(root, this.cart.element);
    document.body.append(this.top.element, this.cart.element);
    this.history.push(start.live?.id ?? '');
    this.at = 0;
    this.show(start);
  }

  /** Lays the shown page out again, at the window's width now. */
  draw(): void {
    if (!this.shown) return;
    const { data, options, forms } = this.shown;
    const actions = this.actions(data, options, forms);
    const drawn = forms.drawn();
    const blocks = blockMap(drawn.page.blocks);
    this.shown.blocks = blocks;
    const placement = render({ ...data, layout: drawn.layout }, this.root, blocks, data.live ? liveDecorate(data.live.links, actions) : undefined);
    if (data.live) this.root.dataset.page = data.live.id;
    this.root.dataset.formState = drawn.key;
    window.lpDrawn = { page: drawn.page, layout: drawn.layout };
    const bg = getComputedStyle(this.root).getPropertyValue('--lp-bg');
    document.documentElement.style.background = bg;
    document.body.style.background = bg;
    for (const name of ['--lp-bg', '--lp-surface', '--lp-soft', '--lp-line', '--lp-field', '--lp-ink', '--lp-muted', '--lp-title', '--lp-accent', '--lp-on-accent', '--lp-tint', '--lp-body']) {
      const value = getComputedStyle(this.root).getPropertyValue(name);
      this.cart.element.style.setProperty(name, value);
      this.top.element.style.setProperty(name, value);
    }
    this.top.update(data.live?.backToTop, placement.frame.tier);
  }

  go(id: string): void {
    const data = this.pages.get(id);
    if (!data) return;
    this.history.splice(this.at + 1, this.history.length, id);
    this.at = this.history.length - 1;
    this.show(data);
    this.focusPage();
  }

  step(by: -1 | 1): void {
    const id = this.history[this.at + by];
    const data = id === undefined ? undefined : this.pages.get(id);
    if (!data) return;
    this.at += by;
    this.show(data);
    this.focusPage();
  }

  /** After a link, the keyboard starts at the top of the new page, as after a page load. */
  private focusPage(): void {
    this.root.tabIndex = -1;
    this.root.focus({ preventScroll: true });
  }

  /** Escape closes the bag or an open compact menu first; otherwise it leaves Preview. */
  escape(): void {
    if (this.cart.isOpen) this.cart.close();
    else if (closeNavMenus(this.root)) return;
    else this.send({ source: 'lp-site', type: 'escape' });
  }

  private show(data: ExportedPage): void {
    const id = data.live?.id ?? '';
    if (!this.options.has(id)) this.options.set(id, new Map());
    const forms = this.forms.get(id) ?? new PageForms(data);
    this.forms.set(id, forms);
    this.shown = { data, blocks: blockMap(data.blocks), options: this.options.get(id) ?? new Map(), forms };
    this.useTheme(data.theme);
    document.title = data.title;
    this.draw();
    window.scrollTo(0, 0);
    this.top.place();
    this.post();
  }

  private useTheme(theme: string | undefined): void {
    const css = this.bundle?.themes[packById(theme).id];
    const style = document.getElementById('lp-theme');
    if (css !== undefined && style && style.textContent !== css) style.textContent = css;
  }

  /** An order sent or a form sent: the Thank you page, else back to the page with nothing changed. */
  private end(): void {
    const thanks = this.shown?.data.live?.thanks;
    if (thanks === undefined) return;
    if (this.bundle) this.go(thanks);
    else window.location.assign(this.shown?.data.live?.files[thanks] ?? '#');
  }

  private actions(data: ExportedPage, options: Map<string, number>, forms: PageForms): LiveActions {
    const live = data.live;
    return {
      href: (t) => this.href(t),
      follow: (t, e) => this.follow(t, e),
      add: (block, index) => {
        const product = live?.product;
        if (!live || !product) return;
        const chosen = Object.entries(live.links).filter(([, ts]) => ts.some((t) => t !== null && 'action' in t && t.action === 'choose')).map(([b]) => this.label(b, options.get(b) ?? 0));
        const label = index > 0 ? [this.label(block, index)] : [];
        const detail = [product.detail, ...chosen, ...label].filter((s): s is string => Boolean(s)).join(', ');
        this.cart.add({ name: product.name, price: product.price, ...(detail ? { detail } : {}) });
      },
      answers: (block) => forms.answersOf(block),
      answer: (block, field, value) => {
        if (forms.answer(block, field, value)) reflow(this.root, () => this.draw());
      },
      send: (block, answers) => {
        window.lpSent = [...(window.lpSent ?? []), { block, answers }];
        this.end();
      },
      chosen: (block) => options.get(block) ?? 0,
      choose: (block, index) => {
        options.set(block, index);
      },
    };
  }

  private label(block: string, index: number): string | undefined {
    const b = this.shown?.blocks.get(block);
    return b?.kind === 'buttons' || b?.kind === 'hero' ? b.labels[index] : undefined;
  }

  private href(t: Target): string {
    if ('href' in t) return t.href;
    if ('anchor' in t) return `#${t.anchor}`;
    if ('page' in t) return this.bundle ? `#/${t.page}` : this.shown?.data.live?.files[t.page] ?? '#';
    return '#';
  }

  private follow(t: Target, e: MouseEvent): void {
    if ('anchor' in t) {
      e.preventDefault();
      const box = this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(t.anchor)}"]`);
      box?.scrollIntoView({ block: 'start' });
      box?.querySelector<HTMLElement>('a, button, input')?.focus({ preventScroll: true });
    } else if ('page' in t && this.bundle) {
      e.preventDefault();
      this.go(t.page);
    }
  }

  private post(): void {
    const id = this.history[this.at] ?? '';
    this.send({
      source: 'lp-site', type: 'state', page: id, title: this.pages.get(id)?.title ?? document.title,
      canBack: this.at > 0, canForward: this.at < this.history.length - 1, count: this.cart.items.length,
    });
  }

  private send(event: SiteEvent): void {
    if (this.framed) window.parent.postMessage(event, '*');
  }
}
