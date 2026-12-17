/**
 * "Only show when…" (SPEC 2.5, Forms): a field or section's condition as plain choices. Each rule picks an earlier
 * field, what to check and the answer to check for; with more than one rule, all of them or any one must hold.
 */
import { conditionText, fieldsBefore, opsFor, optionsOf, opWords, type Condition, type Field, type Form, type Rule } from '../model/formLogic';
import { canCondition, ruleField, ruleFor } from '../model/formEdit';
import { LIMITS } from '../model/limits';

const [, MAX_RULES] = LIMITS.form.rules;

interface RulesProps {
  form: Form;
  index: number;
  name: string;
  when: Condition | undefined;
  /** A structural change (one undo step), and a typed one (joins the last step while typing). */
  onStep(when: Condition | undefined): void;
  onType(when: Condition | undefined): void;
}

function ValueControl({ rule, field, name, onStep, onType }: { rule: Rule; field: Field; name: string; onStep(rule: Rule): void; onType(rule: Rule): void }) {
  if (rule.op === 'answered' || rule.op === 'empty') return null;
  const options = optionsOf(field);
  const label = `${name} answer`;
  if (rule.op === 'any-of') {
    const chosen = Array.isArray(rule.value) ? rule.value : [];
    const toggle = (o: string, on: boolean) => onStep({ ...rule, value: on ? [...chosen, o] : chosen.filter((c) => c !== o) });
    return (
      <span className="rule-any" role="group" aria-label={label}>
        {options.map((o) => <label key={o} className="check-row"><input type="checkbox" checked={chosen.includes(o)} onChange={(e) => toggle(o, e.target.checked)} />{o}</label>)}
      </span>
    );
  }
  if (options.length > 0) {
    return (
      <select className="input" aria-label={label} value={typeof rule.value === 'string' ? rule.value : ''} onChange={(e) => onStep({ ...rule, value: e.target.value })}>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  if (field.type === 'number') {
    return <input className="input num" type="number" aria-label={label} value={typeof rule.value === 'number' ? rule.value : 0} onChange={(e) => onType({ ...rule, value: Number(e.target.value) || 0 })} />;
  }
  return <input className="input" aria-label={label} value={typeof rule.value === 'string' ? rule.value : ''} onChange={(e) => onType({ ...rule, value: e.target.value })} />;
}

function RuleRow({ form, index, rule, name, onStep, onType, onRemove }: { form: Form; index: number; rule: Rule; name: string; onStep(rule: Rule): void; onType(rule: Rule): void; onRemove(): void }) {
  const fields = fieldsBefore(form, index);
  const field = ruleField(form, index, rule.field);
  const pickField = (id: string) => {
    const next = ruleField(form, index, id);
    if (next) onStep(ruleFor(next));
  };
  return (
    <div className="rule-row" data-testid="rule-row">
      <select className="input" aria-label={`${name} question`} value={rule.field} onChange={(e) => pickField(e.target.value)}>
        {field === undefined && <option value={rule.field}>(removed)</option>}
        {fields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
      </select>
      {field && (
        <select className="input" aria-label={`${name} check`} value={rule.op} onChange={(e) => onStep(ruleFor(field, opsFor(field.type).find((op) => op === e.target.value)))}>
          {opsFor(field.type).map((op) => <option key={op} value={op}>{opWords(op)}</option>)}
        </select>
      )}
      {field && <ValueControl rule={rule} field={field} name={name} onStep={onStep} onType={onType} />}
      <button type="button" className="btn icon-btn" aria-label={`Remove ${name}`} onClick={onRemove}>×</button>
    </div>
  );
}

export function FormRules({ form, index, name, when, onStep, onType }: RulesProps) {
  if (!canCondition(form, index)) return null;
  const add = () => {
    const field = fieldsBefore(form, index).reverse().find((f) => optionsOf(f).length > 0) ?? fieldsBefore(form, index).at(-1);
    if (!field) return;
    const rule = ruleFor(field);
    onStep(when ? { ...when, rules: [...when.rules, rule] } : { rules: [rule] });
  };
  if (!when) return <button type="button" className="btn ghost show-when" data-testid="add-condition" onClick={add}>Only show when…</button>;
  const set = (i: number, rule: Rule, step: boolean) => (step ? onStep : onType)({ ...when, rules: when.rules.map((r, j) => (j === i ? rule : r)) });
  const remove = (i: number) => onStep(when.rules.length <= 1 ? undefined : { ...when, rules: when.rules.filter((_, j) => j !== i) });
  return (
    <div className="show-when-box" data-testid="condition">
      <p className="hint" data-testid="condition-text">{conditionText(form, when)}</p>
      {when.rules.length > 1 && (
        <label className="field-label">Show it when
          <select className="input" aria-label={`${name} match`} value={when.match ?? 'all'} onChange={(e) => onStep({ ...when, match: e.target.value === 'any' ? 'any' : 'all' })}>
            <option value="all">all of these are true</option>
            <option value="any">any one of these is true</option>
          </select>
        </label>
      )}
      {when.rules.map((rule, i) => (
        <RuleRow key={i} form={form} index={index} rule={rule} name={`${name} rule ${i + 1}`} onStep={(r) => set(i, r, true)} onType={(r) => set(i, r, false)} onRemove={() => remove(i)} />
      ))}
      {when.rules.length < MAX_RULES && <button type="button" className="btn ghost" data-testid="add-rule" onClick={add}>+ And another rule</button>}
    </div>
  );
}
