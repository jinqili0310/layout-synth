/**
 * The top bar's menu. A merchant gets "More": device presets and Delete page. Developer mode (model/devMode.ts)
 * turns it into "Tools" and adds the engine and test tools: sample and random pages, box outlines and Verify.
 */
import type { Report } from '@layout-synth/layout-verify';
import { useEffect, useRef, useState } from 'react';
import { DEVICES } from '../model/limits';
import { Icon } from './icons';

export type VerifyState = { status: 'idle' | 'running' } | { status: 'done'; report: Report; ms: number } | { status: 'failed'; message: string };

export interface ToolsMenuProps {
  title: string;
  /** Developer mode: show the engine and test tools. */
  dev: boolean;
  deviceId: string | undefined;
  outlines: boolean;
  verify: VerifyState;
  onSample(): void;
  onWebsite(): void;
  onRandom(blocks: number, seed: number): void;
  onDevice(id: string | undefined): void;
  onOutlines(on: boolean): void;
  onVerify(): void;
  onDelete(): void;
  onLeaveDev(): void;
}

const RANDOM_SIZES = [30, 200, 1000] as const;

export function verifyLabel(verify: VerifyState): string {
  if (verify.status === 'running') return 'Verifying…';
  if (verify.status === 'failed') return `Verifier error: ${verify.message}`;
  if (verify.status !== 'done') return '';
  const { report, ms } = verify;
  if (report.ok) return `Verified: 0 violations at every width (${Math.round(ms)} ms)`;
  const codes = Object.entries(report.counts).filter(([, n]) => (n ?? 0) > 0).map(([code, n]) => `${code} ×${n}`).join(', ');
  return `${report.violations.length}${report.truncated ? '+' : ''} violations: ${codes}`;
}

function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: MouseEvent): void => {
      if (ref.current && e.target instanceof Node && !ref.current.contains(e.target)) close();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

function RandomPage({ onRandom }: { onRandom(blocks: number, seed: number): void }) {
  const [size, setSize] = useState<number>(RANDOM_SIZES[1]);
  const [seed, setSeed] = useState(1);
  return (
    <div className="menu-row">
      <select className="input" aria-label="Random page size" value={size} onChange={(e) => setSize(Number(e.target.value))}>
        {RANDOM_SIZES.map((n) => <option key={n} value={n}>{`${n} blocks`}</option>)}
      </select>
      <button type="button" className="btn" data-testid="random-page" onClick={() => { onRandom(size, seed); setSeed(seed + 1); }}>Random page</button>
    </div>
  );
}

function DevPages(props: ToolsMenuProps) {
  return (
    <>
      <div className="menu-title">Pages</div>
      <button type="button" className="btn" data-testid="sample-page" onClick={props.onSample}>Sample page</button>
      <button type="button" className="btn" data-testid="website-page" onClick={props.onWebsite}>Website sample</button>
      <RandomPage onRandom={props.onRandom} />
    </>
  );
}

function DevCheck({ verify, onVerify }: { verify: VerifyState; onVerify(): void }) {
  return (
    <>
      <div className="menu-title">Check</div>
      <div className="menu-row">
        <button type="button" className="btn" data-testid="verify" disabled={verify.status === 'running'} onClick={onVerify}>Verify</button>
        <span className={verify.status === 'done' && verify.report.ok ? 'verify ok' : 'verify'} data-testid="verify-result">{verifyLabel(verify)}</span>
      </div>
    </>
  );
}

export function ToolsMenu(props: ToolsMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  const { dev } = props;
  const label = dev ? 'Tools' : 'More';
  return (
    <div className="menu-anchor" ref={ref}>
      <button type="button" className="btn ghost" aria-expanded={open} data-testid="tools" onClick={() => setOpen(!open)}><Icon name={dev ? 'tools' : 'more'} size={14} />{label}</button>
      {open && (
        <div className="menu" role="dialog" aria-label={label} data-testid="tools-menu">
          {dev && <DevPages {...props} />}
          <div className="menu-title">View</div>
          <select className="input" aria-label="Device" data-testid="device" value={props.deviceId ?? ''} onChange={(e) => props.onDevice(e.target.value || undefined)}>
            <option value="">Device preset…</option>
            {DEVICES.map((d) => <option key={d.id} value={d.id}>{`${d.label} ${d.width}×${d.height}`}</option>)}
          </select>
          {dev && <label className="menu-check"><input type="checkbox" data-testid="outlines" checked={props.outlines} onChange={(e) => props.onOutlines(e.target.checked)} />Box outlines</label>}
          {dev && <DevCheck verify={props.verify} onVerify={props.onVerify} />}
          <div className="menu-sep" />
          <button type="button" className="btn danger" data-testid="delete-page" onClick={props.onDelete}>Delete page</button>
          {dev && <button type="button" className="btn ghost" data-testid="dev-off" onClick={props.onLeaveDev}>Leave developer mode</button>}
        </div>
      )}
    </div>
  );
}
