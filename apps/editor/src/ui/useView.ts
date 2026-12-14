/**
 * The viewport the page is shown at. `?w=<px>` sets the starting width, `?fit=1` starts in fit-window mode and
 * `?all=1` draws every box instead of only those near the view (used by the Playwright checks).
 */
import { useMemo, useState } from 'react';
import { DEVICES, MAX_WIDTH, MIN_WIDTH } from '../model/limits';

export interface View {
  width: number;
  fit: boolean;
  deviceId: string | undefined;
  foldHeight: number | undefined;
  outlines: boolean;
  /** The grid overlay while editing, on by default and remembered across visits. */
  grid: boolean;
  drawAll: boolean;
  /** Zoom relative to the fitted scale (1 = the page fits the canvas, never larger than 100%). */
  zoom: number;
  setZoom(zoom: number): void;
  setWidth(width: number): void;
  setFit(fit: boolean): void;
  setDevice(id: string | undefined): void;
  setOutlines(on: boolean): void;
  setGrid(on: boolean): void;
  setPanelWidth(width: number): void;
}

const DEFAULT_WIDTH = 1280;
const GRID_KEY = 'layout-synth.grid';

function storedGrid(): boolean {
  try {
    return window.localStorage.getItem(GRID_KEY) !== 'off';
  } catch {
    return true;
  }
}

function storeGrid(on: boolean): void {
  try {
    window.localStorage.setItem(GRID_KEY, on ? 'on' : 'off');
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
}
export const ZOOM_RANGE: readonly [number, number] = [0.25, 4];

function startingParams(): { width: number; fit: boolean; drawAll: boolean } {
  const params = new URLSearchParams(window.location.search);
  const w = Number(params.get('w'));
  const width = Number.isFinite(w) && w >= MIN_WIDTH && w <= MAX_WIDTH ? Math.round(w) : DEFAULT_WIDTH;
  return { width, fit: params.get('fit') === '1', drawAll: params.get('all') === '1' };
}

export function useView(): View {
  const [start] = useState(startingParams);
  const [chosen, setChosen] = useState(start.width);
  const [panel, setPanel] = useState(start.width);
  const [fit, setFit] = useState(start.fit);
  const [deviceId, setDeviceId] = useState<string | undefined>();
  const [outlines, setOutlines] = useState(false);
  const [grid, setGridState] = useState(storedGrid);
  const [zoom, setZoomState] = useState(1);
  const width = fit ? panel : chosen;
  const device = deviceId ? DEVICES.find((d) => d.id === deviceId) : undefined;

  return useMemo<View>(() => ({
    width,
    fit,
    deviceId: fit ? undefined : deviceId,
    foldHeight: device && !fit ? Math.floor((width * device.aspect[1]) / device.aspect[0]) : undefined,
    outlines,
    grid,
    drawAll: start.drawAll,
    zoom,
    setZoom: (z) => setZoomState(Math.min(ZOOM_RANGE[1], Math.max(ZOOM_RANGE[0], z))),
    setWidth: (w) => {
      setChosen(w);
      if (device && (w < device.widths[0] || w > device.widths[1])) setDeviceId(undefined);
    },
    setFit,
    setDevice: (id) => {
      setDeviceId(id);
      const picked = DEVICES.find((d) => d.id === id);
      if (picked) setChosen(picked.width);
    },
    setOutlines,
    setGrid: (on) => {
      storeGrid(on);
      setGridState(on);
    },
    setPanelWidth: setPanel,
  }), [width, fit, deviceId, device, outlines, grid, start.drawAll, zoom]);
}
