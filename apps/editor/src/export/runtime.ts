/**
 * The script inside a downloaded or previewed page: it draws the page at the window's width (render.ts) and makes
 * its links, buttons, forms and bag work (router.ts). In Preview it also takes Back, Forward and Escape from the
 * Preview bar around the frame, and hides the frame's scroll bar so the page is exactly as wide as the device.
 */
import { Site, type HostCommand } from './router';
import type { ExportedPage, SiteBundle } from './types';

function json<T>(id: string): T | undefined {
  const source = document.getElementById(id);
  return source ? (JSON.parse(source.textContent ?? 'null') as T) : undefined;
}

function isCommand(value: unknown): value is HostCommand {
  return typeof value === 'object' && value !== null && (value as { source?: unknown }).source === 'lp-host';
}

function start(): void {
  const data = json<ExportedPage>('page-data');
  const root = document.getElementById('page');
  if (!data || !root) return;
  const bundle = json<SiteBundle>('site-data');
  if (bundle && window.parent !== window) document.documentElement.classList.add('lp-framed');
  const site = new Site(root, data, bundle);
  let frame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => site.draw());
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') site.escape();
  });
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !isCommand(e.data)) return;
    site.step(e.data.type === 'back' ? -1 : 1);
  });
}

start();
