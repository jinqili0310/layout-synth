/**
 * The visitor's bag in Preview and in a download (docs/editor/preview.md): items come only from the page's own
 * product data (targets.ts `productOf`), nothing is sent anywhere, and Check out only goes to the Thank you page.
 * The bag button shows once something is in the bag; adding opens the drawer, as a shop's cart drawer does.
 */

export interface CartItem {
  name: string;
  price: string;
  detail?: string;
}

const AMOUNT = /^([^0-9]*)([0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/;

/** The sum of the items' prices in the first item's currency; undefined for an empty bag or a price that is not a plain amount. */
export function cartTotal(items: readonly CartItem[]): string | undefined {
  if (items.length === 0) return undefined;
  let sum = 0;
  let unit: string | undefined;
  for (const item of items) {
    const m = AMOUNT.exec(item.price.trim());
    if (!m) return undefined;
    const [, prefix = '', digits = '0', suffix = ''] = m;
    if (suffix.trim() !== '' || (unit !== undefined && unit !== prefix)) return undefined;
    unit = prefix;
    sum += Number(digits.replace(/,/g, ''));
  }
  const cents = Math.round(sum * 100) % 100 !== 0;
  return `${unit ?? ''}${cents ? sum.toFixed(2) : String(Math.round(sum))}`;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface CartHooks {
  checkout(): void;
  changed(count: number): void;
  /** The page behind the drawer, made inert while it is open. */
  page: HTMLElement;
}

export class Cart {
  readonly items: CartItem[] = [];
  readonly element = make('div', 'lp-chrome');
  private readonly bag = make('button', 'lp-bag');
  private readonly drawer = make('div', 'lp-drawer');
  private readonly list = make('ul', 'lp-items');
  private readonly total = make('p', 'lp-total');
  private opener: HTMLElement | undefined;

  constructor(private readonly hooks: CartHooks) {
    this.bag.type = 'button';
    this.bag.setAttribute('aria-haspopup', 'dialog');
    this.bag.addEventListener('click', () => this.open());
    const scrim = make('div', 'lp-scrim');
    scrim.addEventListener('click', () => this.close());
    this.drawer.setAttribute('role', 'dialog');
    this.drawer.setAttribute('aria-modal', 'true');
    this.drawer.setAttribute('aria-label', 'Your bag');
    const checkout = this.action('Check out', 'lc-button lc-button-primary', () => {
      this.items.length = 0;
      this.close(false);
      this.hooks.checkout();
    });
    const keep = this.action('Keep shopping', 'lc-button', () => this.close());
    const actions = make('div', 'lp-drawer-actions');
    actions.append(checkout, keep);
    this.drawer.append(make('h2', 'lp-drawer-title', 'Your bag'), this.list, this.total, actions);
    this.element.append(this.bag, scrim, this.drawer);
    this.paint();
  }

  get isOpen(): boolean {
    return this.element.classList.contains('lp-open');
  }

  add(item: CartItem): void {
    this.items.push(item);
    this.update();
    this.open();
  }

  open(): void {
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    this.element.classList.add('lp-open');
    this.hooks.page.inert = true;
    this.drawer.querySelector<HTMLElement>('.lp-drawer-actions button')?.focus();
  }

  close(restoreFocus = true): void {
    this.element.classList.remove('lp-open');
    this.hooks.page.inert = false;
    if (restoreFocus) (this.items.length > 0 ? this.bag : this.opener)?.focus();
    this.update();
  }

  private action(text: string, cls: string, run: () => void): HTMLButtonElement {
    const node = make('button', `lc ${cls}`, text);
    node.type = 'button';
    node.addEventListener('click', run);
    return node;
  }

  private row(item: CartItem, index: number): HTMLLIElement {
    const li = make('li', 'lp-item');
    const remove = this.action('Remove', 'lc-link', () => {
      this.items.splice(index, 1);
      this.update();
      this.drawer.querySelector<HTMLElement>('.lp-drawer-actions button')?.focus();
    });
    remove.setAttribute('aria-label', `Remove ${item.name}`);
    li.append(make('span', 'lp-item-name', item.name), make('span', 'lp-item-price', item.price));
    if (item.detail) li.append(make('span', 'lp-item-detail', item.detail));
    li.append(remove);
    return li;
  }

  private update(): void {
    this.paint();
    this.hooks.changed(this.items.length);
  }

  private paint(): void {
    const n = this.items.length;
    this.bag.textContent = `Bag (${n})`;
    this.bag.setAttribute('aria-label', `Bag, ${n} ${n === 1 ? 'item' : 'items'}`);
    this.bag.hidden = n === 0;
    this.list.replaceChildren(...this.items.map((item, i) => this.row(item, i)));
    if (n === 0) this.list.appendChild(make('li', 'lp-item lp-empty', 'Your bag is empty.'));
    const total = cartTotal(this.items);
    this.total.textContent = n > 0 && total !== undefined ? `Total ${total}` : '';
    this.drawer.querySelector<HTMLButtonElement>('.lc-button-primary')?.toggleAttribute('disabled', n === 0);
  }
}
