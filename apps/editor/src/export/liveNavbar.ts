/**
 * A compact menu bar's menu button for a visitor (SPEC 2.5 "Menu bar arrangements"; docs/editor/preview.md): the
 * drawn `.lc-nav-toggle` becomes a button that opens and closes a list of the bar's links under it. The canvas
 * draws no list, so nothing hidden is laid out there. Escape, or focus leaving the bar, closes the list.
 */
import type { Block } from '@layout-synth/layout';
import { swap } from './swap';
import type { Target } from './targets';

const OPEN = 'lp-nav-open';

function setOpen(node: HTMLElement, toggle: HTMLElement, list: HTMLElement, open: boolean): void {
  node.classList.toggle(OPEN, open);
  toggle.setAttribute('aria-expanded', String(open));
  list.hidden = !open;
}

function navList(block: Block, targets: readonly (Target | null)[], link: (span: Element, target: Target) => HTMLElement): HTMLElement {
  const list = document.createElement('ul');
  list.className = 'lp-nav-list';
  list.id = `${block.id}-nav-list`;
  list.dataset.testid = 'nav-list';
  const labels = block.kind === 'menu' ? block.links : [];
  labels.forEach((label, i) => {
    const target = targets[i + 1];
    if (!target || 'action' in target || 'broken' in target) return;
    const item = document.createElement('li');
    const span = document.createElement('span');
    span.className = 'lc lc-link';
    span.textContent = label;
    item.appendChild(span);
    list.appendChild(item);
    link(span, target);
  });
  return list;
}

export function liveNavToggle(node: HTMLElement, block: Block, targets: readonly (Target | null)[], link: (span: Element, target: Target) => HTMLElement): void {
  const drawn = node.querySelector('.lc-nav-toggle');
  if (!drawn || block.kind !== 'menu') return;
  const toggle = swap(drawn, 'button') as HTMLButtonElement;
  toggle.type = 'button';
  toggle.setAttribute('aria-label', 'Menu');
  const list = navList(block, targets, link);
  toggle.setAttribute('aria-controls', list.id);
  list.style.top = toggle.style.top ? `calc(${toggle.style.top} + ${toggle.style.height || '0px'} + 8px)` : '100%';
  node.appendChild(list);
  setOpen(node, toggle, list, false);
  toggle.addEventListener('click', () => setOpen(node, toggle, list, !node.classList.contains(OPEN)));
  node.addEventListener('focusout', (e) => {
    const to = e.relatedTarget;
    if (!(to instanceof Node) || !node.contains(to)) setOpen(node, toggle, list, false);
  });
}

/** Closes an open compact menu; true when there was one (Escape then does nothing else). */
export function closeNavMenus(root: ParentNode): boolean {
  const open = [...root.querySelectorAll<HTMLElement>(`.${OPEN}`)];
  for (const node of open) {
    const toggle = node.querySelector<HTMLElement>('.lc-nav-toggle');
    const list = node.querySelector<HTMLElement>('.lp-nav-list');
    if (toggle && list) setOpen(node, toggle, list, false);
    toggle?.focus();
  }
  return open.length > 0;
}
