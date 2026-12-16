/**
 * Makes a drawn page work for a visitor (docs/editor/preview.md): the marks render.ts draws as spans become links,
 * buttons and text fields where targets.ts gave them a target, so they take the pointer, the keyboard and focus.
 * They keep the classes and positions of the marks, so the page looks the same as on the canvas.
 */
import type { Block } from '@layout-synth/layout';
import type { Decorate } from './render';
import type { Target } from './targets';

export interface LiveActions {
  /** The address of a link (Preview routes it; a download opens the sibling file). */
  href(target: Target): string;
  /** A link was followed; Preview shows the page itself instead of loading the address. */
  follow(target: Target, event: MouseEvent): void;
  add(block: string, index: number): void;
  submit(): void;
  /** The chosen option of a row of options (the first until the visitor picks one). */
  chosen(block: string): number;
  choose(block: string, index: number): void;
}

function swap(span: Element, tag: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = span.className;
  if (span instanceof HTMLElement) node.style.cssText = span.style.cssText;
  node.textContent = span.textContent;
  if (span instanceof HTMLElement && span.title) node.title = span.title;
  span.replaceWith(node);
  return node;
}

function link(span: Element, target: Target, actions: LiveActions): HTMLElement {
  const node = swap(span, 'a');
  node.setAttribute('href', actions.href(target));
  if ('external' in target) {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
  node.addEventListener('click', (e) => actions.follow(target, e));
  return node;
}

/** A button whose chosen link no longer goes anywhere: it says so instead of doing nothing quietly. */
function brokenButton(span: Element, why: string): HTMLElement {
  const node = button(span, 'button');
  node.setAttribute('aria-disabled', 'true');
  node.dataset.broken = 'true';
  node.title = why;
  return node;
}

function button(span: Element, type: 'button' | 'submit'): HTMLButtonElement {
  const node = swap(span, 'button') as HTMLButtonElement;
  node.type = type;
  return node;
}

function showChoice(chips: readonly HTMLElement[], chosen: number): void {
  chips.forEach((chip, i) => {
    chip.classList.toggle('lc-button-primary', i === chosen);
    chip.setAttribute('aria-pressed', String(i === chosen));
  });
}

function chipNode(span: Element, target: Target | null, block: Block, index: number, actions: LiveActions): HTMLElement | undefined {
  if (target === null) return span.classList.contains('lc-button') ? button(span, 'button') : undefined;
  if ('page' in target || 'anchor' in target || 'href' in target) return link(span, target, actions);
  if ('broken' in target) return brokenButton(span, target.broken);
  if (target.action === 'submit') return button(span, 'submit');
  const node = button(span, 'button');
  if (target.action === 'add') node.addEventListener('click', () => actions.add(block.id, index));
  return node;
}

function liveChips(node: HTMLElement, block: Block, targets: readonly (Target | null)[], actions: LiveActions): void {
  const options: HTMLElement[] = [];
  [...node.querySelectorAll('.lc-chip')].forEach((span, i) => {
    const target = targets[i] ?? null;
    const made = chipNode(span, target, block, i, actions);
    if (made && target && 'action' in target && target.action === 'choose') options.push(made);
  });
  if (options.length === 0) return;
  showChoice(options, actions.chosen(block.id));
  options.forEach((chip, i) => chip.addEventListener('click', () => {
    actions.choose(block.id, i);
    showChoice(options, i);
  }));
}

/**
 * A footer's links: each `.lc-footer-link` line names its link in `data-item` (compositeMarks.ts). A link that
 * wraps is one stop for the keyboard and screen readers: its later lines are links too, but out of the tab order.
 */
function liveFooter(node: HTMLElement, targets: readonly (Target | null)[], actions: LiveActions): void {
  const seen = new Set<string>();
  [...node.querySelectorAll<HTMLElement>('.lc-footer-link')].forEach((span) => {
    const item = span.dataset.item ?? '';
    const target = targets[Number(item)];
    if (!target || !('page' in target || 'anchor' in target)) return;
    const made = link(span, target, actions);
    made.dataset.item = item;
    if (seen.has(item)) {
      made.tabIndex = -1;
      made.setAttribute('aria-hidden', 'true');
    }
    seen.add(item);
  });
}

/**
 * A form whose fields take typing and whose button sends it. The marks stay where render.ts put them, as direct
 * children of the box, and join an empty form through the form attribute.
 */
function liveForm(node: HTMLElement, block: Block & { kind: 'form' }, actions: LiveActions): void {
  const form = document.createElement('form');
  form.id = `lp-form-${block.id}`;
  form.className = 'lp-form';
  form.setAttribute('aria-label', block.title);
  node.appendChild(form);
  [...node.querySelectorAll('.lc-field')].forEach((span, i) => {
    const input = swap(span, 'input') as HTMLInputElement;
    const entry = block.fields[i];
    const label = typeof entry === 'string' ? entry : `Field ${i + 1}`;
    input.name = label;
    input.setAttribute('aria-label', label);
    input.setAttribute('form', form.id);
    if (/e-?mail/i.test(label)) input.type = 'email';
  });
  node.querySelectorAll('button[type=submit]').forEach((b) => b.setAttribute('form', form.id));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    actions.submit();
  });
}

/** A product card or its picture as one link over the whole box. */
function cover(node: HTMLElement, block: Block, target: Target, actions: LiveActions): void {
  const a = document.createElement('a');
  a.className = 'lp-cover';
  a.setAttribute('href', actions.href(target));
  const name = block.kind === 'card' ? block.title : block.kind === 'price' ? block.plan : block.kind === 'image' ? block.alt || block.caption || '' : '';
  a.setAttribute('aria-label', name);
  a.addEventListener('click', (e) => actions.follow(target, e));
  node.appendChild(a);
}

export function liveDecorate(links: Readonly<Record<string, (Target | null)[]>>, actions: LiveActions): Decorate {
  return (node, block) => {
    const targets = links[block.id];
    if (!targets) return;
    if (block.kind === 'footer') return liveFooter(node, targets, actions);
    if (['menu', 'buttons', 'hero', 'form'].includes(block.kind)) liveChips(node, block, targets, actions);
    if (block.kind === 'form') return liveForm(node, block, actions);
    if (['menu', 'buttons', 'hero'].includes(block.kind)) return;
    const first = targets[0];
    if (first) cover(node, block, first, actions);
  };
}
