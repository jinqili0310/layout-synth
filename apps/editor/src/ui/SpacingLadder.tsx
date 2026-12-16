/**
 * The spacing ladder in the Style tab (docs/editor/spacing.md): margin, gutter, row gap and section gap as steps on
 * the proportion's spacing scale, each with its size at the current width, its relations and a smaller / larger
 * button. A button the spacing rules refuse is disabled and names its reason. The selected gap's role is marked.
 */
import type { Heuristic, SpacingRole, TierData } from '@layout-synth/layout';
import { useEffect, useRef } from 'react';
import { ROLE_HELP, ROLE_NAMES, SPACING_ROLES, floorReason, pinnedReason, relationLabel, scaleStep, stepRole, type Steps } from '../model/spacing';

export interface SpacingLadderProps {
  heuristic: Heuristic;
  steps: Steps;
  tier: TierData;
  /** The viewport width the ladder describes. */
  width: number;
  selectedRole: SpacingRole | undefined;
  refused: { role: SpacingRole; message: string } | undefined;
  onStep(role: SpacingRole, delta: number): void;
}

function StepButton({ props, role, delta }: { props: SpacingLadderProps; role: SpacingRole; delta: number }) {
  const out = stepRole(props.heuristic, props.steps, role, delta);
  const word = delta < 0 ? 'Smaller' : 'Larger';
  return (
    <button
      type="button" className="btn ladder-step" data-testid={`ladder-${role}-${delta < 0 ? 'down' : 'up'}`} disabled={!out.ok}
      title={out.ok ? `${word} ${ROLE_NAMES[role].toLowerCase()}` : out.message} aria-label={`${word} ${ROLE_NAMES[role].toLowerCase()}`}
      onClick={() => props.onStep(role, delta)}
    >
      {delta < 0 ? '−' : '+'}
    </button>
  );
}

export function SpacingLadder(props: SpacingLadderProps) {
  const { tier, heuristic } = props;
  const most = Math.max(...SPACING_ROLES.map((r) => tier[r]), 1);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (props.selectedRole) ref.current?.querySelector('.ladder-row.on')?.scrollIntoView?.({ block: 'nearest' });
  }, [props.selectedRole]);
  return (
    <div className="ladder" data-testid="spacing-ladder" ref={ref}>
      {SPACING_ROLES.map((role) => {
        const value = tier[role];
        const pinned = pinnedReason(tier, role);
        const floored = floorReason(heuristic, props.steps, role, props.width);
        const on = role === props.selectedRole;
        return (
          <div key={role} className={on ? 'ladder-row on' : 'ladder-row'} data-testid={`ladder-${role}`} data-value={value} data-step={props.steps[role]} aria-current={on ? 'true' : undefined} title={ROLE_HELP[role]}>
            <span className="ladder-name">{ROLE_NAMES[role]}</span>
            <span className="ladder-bar" aria-hidden="true"><i className={`ladder-fill ${role}`} style={{ width: `${(100 * value) / most}%` }} /></span>
            <span className="ladder-value">{`${value} px`}<span className="ladder-scale">{` · step ${scaleStep(heuristic, value) ?? '?'}`}</span></span>
            <StepButton props={props} role={role} delta={-1} />
            <StepButton props={props} role={role} delta={1} />
            {on && <span className="ladder-relation" data-testid="ladder-relation">{relationLabel(heuristic, tier, role)}</span>}
            {pinned && <span className="ladder-note">{`${pinned}; your step applies on other widths.`}</span>}
            {floored && <span className="ladder-note" data-testid={`ladder-${role}-floor`}>{`${floored}; your step applies on other widths.`}</span>}
            {props.refused?.role === role && <span className="ladder-note refused" role="status" data-testid="ladder-refused">{props.refused.message}</span>}
          </div>
        );
      })}
    </div>
  );
}
