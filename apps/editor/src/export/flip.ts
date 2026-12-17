/**
 * The page re-placed after a form shows or hides entries: each box slides from where it was to where the solver
 * put it (a short transform only, nothing else animates), or jumps there when the visitor prefers reduced motion.
 * The keyboard focus and the caret stay on the same control.
 */
const SLIDE_MS = 180;

interface Before { boxes: Map<string, DOMRect>; focus: { block: string; field: string; option?: string; caret: number | null } | undefined }

function focused(root: HTMLElement): Before['focus'] {
  const node = document.activeElement;
  if (!(node instanceof HTMLElement) || !root.contains(node) || node.dataset.field === undefined) return undefined;
  const block = node.closest<HTMLElement>('[data-block]')?.dataset.block ?? '';
  const caret = node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement ? safeCaret(node) : null;
  return { block, field: node.dataset.field, ...(node.dataset.option === undefined ? {} : { option: node.dataset.option }), caret };
}

function safeCaret(node: HTMLInputElement | HTMLTextAreaElement): number | null {
  try {
    return node.selectionStart;
  } catch {
    return null;
  }
}

function restore(root: HTMLElement, focus: Before['focus']): void {
  if (!focus) return;
  const box = root.querySelector(`[data-block="${CSS.escape(focus.block)}"]`);
  const option = focus.option === undefined ? '' : `[data-option="${CSS.escape(focus.option)}"]`;
  const node = box?.querySelector<HTMLElement>(`[data-field="${CSS.escape(focus.field)}"]${option}:not(label)`);
  node?.focus({ preventScroll: true });
  if (focus.caret !== null && (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)) {
    try {
      node.setSelectionRange(focus.caret, focus.caret);
    } catch {
      // Inputs such as number and date have no caret to restore.
    }
  }
}

function boxesOf(root: HTMLElement): Map<string, DOMRect> {
  return new Map([...root.querySelectorAll<HTMLElement>('.lp-box[data-block]')].map((n) => [n.dataset.block ?? '', n.getBoundingClientRect()]));
}

/** Draws the page again with `redraw`, then slides each box from its old place. */
export function reflow(root: HTMLElement, redraw: () => void): void {
  const before: Before = { boxes: boxesOf(root), focus: focused(root) };
  redraw();
  restore(root, before.focus);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const node of root.querySelectorAll<HTMLElement>('.lp-box[data-block]')) {
    const was = before.boxes.get(node.dataset.block ?? '');
    if (!was) continue;
    const now = node.getBoundingClientRect();
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (dx === 0 && dy === 0) continue;
    node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: SLIDE_MS, easing: 'ease-out' });
  }
}
