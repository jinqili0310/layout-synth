/**
 * "See it as a visitor" (docs/editor/preview.md): the site in a frame, working as a visitor's site does (its links,
 * buttons, forms and bag; export/router.ts), at the window's size or a device's (devices.ts). The bar's Back and
 * Forward move in the frame's own history; the device, its rotation and the frame's page and bag outlive each other's
 * changes, because the frame stays the same element. Escape (also inside the frame) and Exit leave.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { HostCommand, SiteEvent, SiteState } from '../export/router';
import { DEVICES, FIT, deviceById, fitScale, frameSize } from './devices';
import { Icon } from './icons';

function useStageSize(): [React.RefObject<HTMLDivElement | null>, { width: number; height: number }] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const measure = (): void => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

function isSiteEvent(value: unknown): value is SiteEvent {
  return typeof value === 'object' && value !== null && (value as { source?: unknown }).source === 'lp-site';
}

/** The frame's messages: its page, history and bag, and Escape pressed inside it. */
function useSiteBridge(frame: React.RefObject<HTMLIFrameElement | null>, onExit: () => void) {
  const [state, setState] = useState<SiteState | undefined>();
  useEffect(() => {
    const onMessage = (e: MessageEvent): void => {
      if (!frame.current || e.source !== frame.current.contentWindow || !isSiteEvent(e.data)) return;
      if (e.data.type === 'escape') onExit();
      else setState(e.data);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKey);
    };
  }, [frame, onExit]);
  const send = useCallback((type: HostCommand['type']) => {
    const command: HostCommand = { source: 'lp-host', type };
    frame.current?.contentWindow?.postMessage(command, '*');
  }, [frame]);
  return { state, send };
}

function DeviceBar({ deviceId, landscape, zoom, onDevice, onRotate }: { deviceId: string; landscape: boolean; zoom: number; onDevice(id: string): void; onRotate(): void }) {
  const device = deviceById(deviceId);
  const size = frameSize(device, landscape);
  return (
    <>
      <div className="preview-devices" role="group" aria-label="Device size">
        {DEVICES.map((d) => (
          <button
            key={d.id} type="button" className={`btn ghost preview-device-btn${d.id === deviceId ? ' on' : ''}`} data-testid={`preview-device-${d.id}`}
            aria-pressed={d.id === deviceId} title={d.size ? `${d.label}, ${d.size.width} × ${d.size.height}` : d.label} onClick={() => onDevice(d.id)}
          >
            <Icon name={d.icon} size={14} /><span className="preview-device-label">{d.label}</span>
          </button>
        ))}
      </div>
      <button type="button" className="btn ghost" data-testid="preview-rotate" aria-pressed={landscape && device.rotates} disabled={!device.rotates} title="Rotate" aria-label="Rotate" onClick={onRotate}>
        <Icon name="rotate" size={14} />
      </button>
      <span className="preview-size" data-testid="preview-size">{size ? `${size.width} × ${size.height}` : 'Window'}</span>
      <span className="preview-zoom" data-testid="preview-zoom" aria-label="Zoom">{zoom}%</span>
    </>
  );
}

export function Preview({ html, onExit }: { html: string | undefined; onExit(): void }) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [stage, space] = useStageSize();
  const [deviceId, setDeviceId] = useState(FIT);
  const [landscape, setLandscape] = useState(false);
  const { state, send } = useSiteBridge(frame, onExit);
  const size = frameSize(deviceById(deviceId), landscape);
  const scale = size && space.width > 0 ? fitScale(size, space) : 1;
  const frameStyle = size ? { width: size.width, height: size.height, transform: `scale(${scale})` } : undefined;
  return (
    <div className="preview" role="dialog" aria-label="Preview" data-testid="preview-overlay">
      <div className="preview-bar" role="toolbar" aria-label="Preview">
        <button type="button" className="btn ghost" data-testid="preview-back" aria-label="Back" title="Back" disabled={!state?.canBack} onClick={() => send('back')}><Icon name="back" size={14} /></button>
        <button type="button" className="btn ghost" data-testid="preview-forward" aria-label="Forward" title="Forward" disabled={!state?.canForward} onClick={() => send('forward')}><Icon name="forward" size={14} /></button>
        <span className="preview-page" data-testid="preview-page" aria-live="polite">{state?.title ?? ''}</span>
        <DeviceBar deviceId={deviceId} landscape={landscape} zoom={Math.round(scale * 100)} onDevice={setDeviceId} onRotate={() => setLandscape((l) => !l)} />
        <button type="button" className="btn primary" data-testid="exit-preview" onClick={onExit}><Icon name="close" size={14} />Exit preview</button>
      </div>
      <div className={`preview-stage${size ? ' sized' : ''}`} ref={stage} data-testid="preview-stage">
        {html === undefined ? <p className="preview-loading" data-testid="preview-loading">Laying out the site…</p> : (
          <div className="preview-device" style={size ? { width: size.width * scale, height: size.height * scale } : undefined} data-testid="preview-device">
            <iframe ref={frame} className="preview-frame" title="Site preview" data-testid="preview-frame" srcDoc={html} style={frameStyle} />
          </div>
        )}
      </div>
    </div>
  );
}
