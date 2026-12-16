/**
 * The Block tab's "Show all / Try answers" switch for a form with conditions, and, while trying, an answer for each
 * shown question that a condition depends on, so each state of the form can be seen on the canvas.
 */
import type { DocComposite } from '../model/compositeDoc';
import { isField, optionsOf, shownEntries, type Field, type Form } from '../model/formLogic';
import type { FormTry } from './useFormTry';

function Answer({ field, value, onAnswer }: { field: Field; value: string | readonly string[] | undefined; onAnswer(value: string | readonly string[]): void }) {
  const label = `Answer ${field.label}`;
  const options = optionsOf(field);
  if (field.type === 'checkboxes') {
    const chosen = Array.isArray(value) ? value : [];
    return (
      <span className="rule-any" role="group" aria-label={label}>
        {options.map((o) => <label key={o} className="check-row"><input type="checkbox" checked={chosen.includes(o)} onChange={(e) => onAnswer(e.target.checked ? [...chosen, o] : chosen.filter((c) => c !== o))} />{o}</label>)}
      </span>
    );
  }
  const text = typeof value === 'string' ? value : '';
  if (options.length > 0) {
    return (
      <select className="input" aria-label={label} value={text} onChange={(e) => onAnswer(e.target.value)}>
        <option value="">(no answer)</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  return <input className="input" aria-label={label} type={field.type === 'number' ? 'number' : 'text'} value={text} onChange={(e) => onAnswer(e.target.value)} />;
}

export function TryAnswers({ block, form }: { block: DocComposite & { kind: 'form' }; form: FormTry }) {
  const doc: Form = block;
  const named = new Set(doc.fields.flatMap((e) => (typeof e === 'string' ? [] : (e.when?.rules ?? []).map((r) => r.field))));
  if (named.size === 0) return null;
  const answers = form.answersOf(block.id);
  const shown = shownEntries(doc, answers);
  const asked = doc.fields.filter((e, i): e is Field => isField(e) && named.has(e.id) && shown[i] === true);
  return (
    <fieldset className="fieldset" data-testid="try-answers">
      <legend>On the page</legend>
      <div className="segmented" role="radiogroup" aria-label="Form view">
        <label className="check-row"><input type="radio" name="form-view" checked={!form.trying} onChange={() => form.setTrying(false)} />Show all</label>
        <label className="check-row"><input type="radio" name="form-view" checked={form.trying} onChange={() => form.setTrying(true)} />Try answers</label>
      </div>
      {form.trying && asked.map((field) => (
        <label key={field.id} className="field-label">{field.label}
          <Answer field={field} value={answers[field.id]} onAnswer={(v) => form.answer(block.id, field.id, v)} />
        </label>
      ))}
    </fieldset>
  );
}
