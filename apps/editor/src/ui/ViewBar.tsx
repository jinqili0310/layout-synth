/** How the page is looked at: heuristic, viewport width, device presets, fit to window, verify. */
import type { Report } from '@layout-synth/layout-verify';
import { HEURISTIC_CHOICES } from '../model/doc';
import { DEVICES, MAX_WIDTH, MIN_WIDTH } from '../model/limits';

export type VerifyState = { status: 'idle' | 'running' } | { status: 'done'; report: Report; ms: number } | { status: 'failed'; message: string };

export interface ViewBarProps {
  heuristicKey: string;
  width: number;
  fit: boolean;
  deviceId: string | undefined;
  outlines: boolean;
  verify: VerifyState;
  onHeuristic(key: string): void;
  onWidth(width: number): void;
  onFit(fit: boolean): void;
  onDevice(id: string | undefined): void;
  onOutlines(on: boolean): void;
  onVerify(): void;
}

function clampWidth(value: number): number {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(value)));
}

function verifyLabel(verify: VerifyState): string {
  if (verify.status === 'running') return 'Verifying…';
  if (verify.status === 'failed') return `Verifier error: ${verify.message}`;
  if (verify.status !== 'done') return '';
  const { report, ms } = verify;
  if (report.ok) return `Verified: 0 violations at every width (${Math.round(ms)} ms)`;
  const codes = Object.entries(report.counts).filter(([, n]) => (n ?? 0) > 0).map(([code, n]) => `${code} ×${n}`).join(', ');
  return `${report.violations.length}${report.truncated ? '+' : ''} violations: ${codes}`;
}

export function ViewBar(props: ViewBarProps) {
  const { heuristicKey, width, fit, deviceId, outlines, verify } = props;
  return (
    <div className="bar">
      <label className="field">
        Heuristic
        <select className="input" aria-label="Heuristic" data-testid="heuristic" value={heuristicKey} onChange={(e) => props.onHeuristic(e.target.value)}>
          {HEURISTIC_CHOICES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </label>
      <label className="field">
        Width
        <input type="range" aria-label="Width slider" data-testid="width-slider" min={MIN_WIDTH} max={MAX_WIDTH} value={width} disabled={fit} onChange={(e) => props.onWidth(clampWidth(Number(e.target.value)))} />
        <input
          className="input num"
          type="number"
          aria-label="Width"
          data-testid="width-input"
          min={MIN_WIDTH}
          max={MAX_WIDTH}
          value={width}
          disabled={fit}
          onChange={(e) => e.target.value !== '' && props.onWidth(clampWidth(Number(e.target.value)))}
        />
        px
      </label>
      <select className="input" aria-label="Device" data-testid="device" value={deviceId ?? ''} disabled={fit} onChange={(e) => props.onDevice(e.target.value || undefined)}>
        <option value="">Device…</option>
        {DEVICES.map((d) => <option key={d.id} value={d.id}>{`${d.label} ${d.width}×${d.height}`}</option>)}
      </select>
      <label className="field"><input type="checkbox" data-testid="fit" checked={fit} onChange={(e) => props.onFit(e.target.checked)} />Fit window</label>
      <label className="field"><input type="checkbox" checked={outlines} onChange={(e) => props.onOutlines(e.target.checked)} />Outlines</label>
      <span className="grow" />
      <button type="button" className="btn" data-testid="verify" disabled={verify.status === 'running'} onClick={props.onVerify}>Verify</button>
      <span className={verify.status === 'done' && verify.report.ok ? 'verify ok' : 'verify'} data-testid="verify-result">{verifyLabel(verify)}</span>
    </div>
  );
}
