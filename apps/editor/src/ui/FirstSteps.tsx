/** "First steps": a short checklist at the bottom of the left sidebar, ticked as each thing is done. */
import { FIRST_STEPS, type FirstStepsState } from '../model/firstSteps';
import { Icon } from './icons';

export interface FirstStepsProps {
  state: FirstStepsState;
  onClose(): void;
}

export function FirstSteps({ state, onClose }: FirstStepsProps) {
  if (state.closed) return null;
  const done = FIRST_STEPS.filter((s) => state.done.includes(s.id)).length;
  return (
    <section className="first-steps" data-testid="first-steps" aria-label="First steps">
      <div className="first-steps-head">
        First steps
        <span className="first-steps-count" data-testid="first-steps-count">{`${done} of ${FIRST_STEPS.length}`}</span>
        <button type="button" className="tool small" aria-label="Close first steps" title="Close" data-testid="first-steps-close" onClick={onClose}>
          <Icon name="close" size={12} />
        </button>
      </div>
      <div className="first-steps-bar"><span style={{ width: `${(100 * done) / FIRST_STEPS.length}%` }} /></div>
      <ul>
        {FIRST_STEPS.map((step) => {
          const ticked = state.done.includes(step.id);
          return (
            <li key={step.id} className={ticked ? 'first-step done' : 'first-step'} data-testid={`first-step-${step.id}`} data-done={ticked ? '1' : '0'}>
              <span className="first-step-tick">{ticked && <Icon name="check" size={10} />}</span>
              <span>
                <span className="first-step-label">{step.label}</span>
                {/* Kept, hidden, once ticked: the card keeps its height (R30). */}
                <span className="first-step-hint" aria-hidden={ticked || undefined}>{step.hint}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
