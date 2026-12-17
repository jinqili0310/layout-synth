/** A drawn mark replaced by a working element of another tag, keeping its classes, position, text and tip. */
export function swap(span: Element, tag: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = span.className;
  if (span instanceof HTMLElement) node.style.cssText = span.style.cssText;
  if (tag !== 'select' && tag !== 'input' && tag !== 'textarea') node.textContent = span.textContent;
  if (span instanceof HTMLElement && span.title) node.title = span.title;
  span.replaceWith(node);
  return node;
}
