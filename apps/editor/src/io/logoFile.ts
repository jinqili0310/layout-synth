/**
 * An uploaded logo (docs/editor/site.md "Logo"): a PNG, JPEG, WebP or SVG file, checked, then kept in the site as a
 * data URL. A raster picture is drawn down to at most 256 px on its longer side (never up) and kept as a PNG, so the
 * same file always stores the same picture; an SVG is kept as uploaded, sized by its width and height or viewBox.
 */
import type { LogoImage } from '../model/logo';

export const LOGO_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
export const LOGO_ACCEPT = '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml';
const SVG = 'image/svg+xml';
const MAX_RASTER_BYTES = 2 * 1024 * 1024;
const MAX_SVG_BYTES = 200 * 1024;
export const LOGO_SIDE = 256;

/** What is wrong with the file, in words, or undefined when it can be a logo. */
export function logoFileProblem(file: { type: string; size: number }): string | undefined {
  if (!LOGO_TYPES.includes(file.type)) return 'Choose a PNG, JPEG, WebP or SVG picture.';
  if (file.type === SVG && file.size > MAX_SVG_BYTES) return 'This SVG is too big: at most 200 KB.';
  if (file.size > MAX_RASTER_BYTES) return 'This picture is too big: at most 2 MB.';
  return undefined;
}

/** The stored size of a picture: at most LOGO_SIDE on its longer side, never larger than it is. */
export function fittedSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, LOGO_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function svgLength(value: string | null): number | undefined {
  const n = value === null || /%$/.test(value.trim()) ? NaN : parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** An SVG's width and height: its own, else its viewBox's, else a square; undefined when it is not an SVG. */
export function svgSize(text: string): { width: number; height: number } | undefined {
  const doc = new DOMParser().parseFromString(text, SVG);
  const root = doc.documentElement;
  if (root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length > 0) return undefined;
  const box = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const [, , vw = NaN, vh = NaN] = box;
  const width = svgLength(root.getAttribute('width')) ?? (vw > 0 ? vw : undefined);
  const height = svgLength(root.getAttribute('height')) ?? (vh > 0 ? vh : undefined);
  return width && height ? { width, height } : { width: 1, height: 1 };
}

function base64(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function readSvg(file: Blob): Promise<LogoImage> {
  const text = await file.text();
  const size = svgSize(text);
  if (!size) throw new Error('This file is not an SVG picture.');
  return { src: `data:${SVG};base64,${base64(text)}`, ...size };
}

async function readRaster(file: Blob): Promise<LogoImage> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This picture could not be read.');
  });
  const size = fittedSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This picture could not be read.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return { src: canvas.toDataURL('image/png'), ...size };
}

/** The file as a logo; rejects with a message in words. */
export function readLogoFile(file: File): Promise<LogoImage> {
  const problem = logoFileProblem(file);
  if (problem) return Promise.reject(new Error(problem));
  return file.type === SVG ? readSvg(file) : readRaster(file);
}
