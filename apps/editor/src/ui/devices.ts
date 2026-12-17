/**
 * Preview's device sizes (docs/editor/preview.md, R29): a few common screens, CSS pixels, portrait. Presets only:
 * the page is shown at exactly that width, in a frame of that size, scaled down when the window is smaller.
 */
import type { IconName } from './icons';

export interface Device {
  id: string;
  label: string;
  icon: IconName;
  /** Portrait size; absent for Fit window, which fills the window. */
  size?: { width: number; height: number };
  /** Phones and tablets turn on their side. */
  rotates: boolean;
}

export const DEVICES: readonly Device[] = [
  { id: 'fit', label: 'Fit window', icon: 'fit', rotates: false },
  { id: 'phone', label: 'Phone', icon: 'phone', size: { width: 390, height: 844 }, rotates: true },
  { id: 'large-phone', label: 'Large phone', icon: 'phone', size: { width: 430, height: 932 }, rotates: true },
  { id: 'tablet', label: 'Tablet', icon: 'tablet', size: { width: 820, height: 1180 }, rotates: true },
  { id: 'laptop', label: 'Laptop', icon: 'laptop', size: { width: 1440, height: 900 }, rotates: false },
  { id: 'desktop', label: 'Desktop', icon: 'desktop', size: { width: 1920, height: 1080 }, rotates: false },
];

export const FIT = 'fit';

export function deviceById(id: string): Device {
  return DEVICES.find((d) => d.id === id) ?? DEVICES[0] ?? { id: FIT, label: 'Fit window', icon: 'fit', rotates: false };
}

/** The frame's size: the device's, turned when it rotates and is turned; undefined for Fit window. */
export function frameSize(device: Device, landscape: boolean): { width: number; height: number } | undefined {
  if (!device.size) return undefined;
  const { width, height } = device.size;
  return landscape && device.rotates ? { width: height, height: width } : { width, height };
}

/** The scale that fits the frame into the space around it, leaving `margin` on each side; never above 1. */
export function fitScale(frame: { width: number; height: number }, space: { width: number; height: number }, margin = 16): number {
  const room = Math.min((space.width - 2 * margin) / frame.width, (space.height - 2 * margin) / frame.height);
  return Math.max(0.05, Math.min(1, room));
}
