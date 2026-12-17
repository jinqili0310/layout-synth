# Forms with conditions (R46)

The contract is SPEC 2.5, Forms. It covers entries, field types, conditions, visibility, the projection of a
state and the states the verifier checks. This page says how the editor, Preview and Download expose them.

## The model

A form's `fields` are entries:

- labels, as in the original form;
- fields `{id, type, label, help?, placeholder?, required?, options?, when?}`;
- sections `{id, section, when?}`.

A form that only has labels keeps its bytes. The editor reads its labels as short text fields, and reads a label
like "Message" as long text and one like "Email" as email (`readEntries`, `apps/editor/src/model/formLogic.ts`).
The first structural edit stores the form as fields.

The field types are short text, long text, email, phone, number, date, one choice (buttons or a list), several
choices and yes/no.

Conditions are built from these checks:

- is, is not;
- is any of;
- contains;
- is answered, is empty;
- is more than, is less than.

A condition combines 1 to 4 checks, and all of them or any one of them must hold. A check may only name a field
that comes before it, so conditions chain but can never form a cycle. The solver and the verifier each refuse a
form whose check names a later field, an unknown field or a value of the wrong type.

## The Block tab

When a form is selected, the Block tab shows:

- **Title** and **Button**.
- **Questions**, one card per entry. Each card has:
  - for a field: its label, its type, "Must be answered", options (one per line, for choice types), help text and
    an example answer;
  - for a section: its title;
  - ↑, ↓ and × buttons. A move is disabled when it would put a check before the field it names. × is disabled on
    the form's last field; removing a field also removes the checks that named it, and a condition left with no
    check. A section left with no field goes too, and a removed section's fields join the section before it.
- Since R51 each entry is a closed summary row (the question, then its kind, "Required" and its condition) that
  opens in place to these fields; one is open at a time, and an added entry opens ([panel.md](panel.md)).
- **+ Question** adds a short text field. **+ Section** adds a section called "More details", with one field
  "Details".
- **Only show when…**, on every entry after the first field, adds a check on the nearest earlier choice field.
  - Each check is a row of three lists: the question, what to check, and the answer. Text and number answers
    are typed.
  - "+ And another rule" adds a check. With two or more checks, "Show it when" offers "all of these are true" or
    "any one of these is true".
  - The rule reads back in words, for example "Shown when What's it about? is Wholesale".

Each change is one undo step: adding, removing or moving an entry, choosing a type, an option, a check or an
answer, and ticking "Must be answered". Typing a label, a text or a typed answer joins the previous step while
you type, as in the rest of the editor. Everything is saved with the page.

## On the canvas

The canvas draws the form in two ways, chosen by **On the page** in the Block tab:

- **Show all** (the default) draws every entry, which is the layout the solver gives the page. Each conditional
  field or section has a small badge on its first line, in the accent colour, saying when it shows (`when-badge`). The badge is editor chrome drawn over the box, like the canvas overlays,
  so it is marked `data-theme-skip` for the theme check; Preview and Download never draw it.
- **Try answers** draws the form as a visitor would see it. Below the toggle are the answers that decide it: one
  control for each shown question that a check names. Choosing an answer re-solves the page for that state, so
  you can see each state on the canvas before you preview it. Try answers changes nothing in the page.

## Verify

Verify checks every visibility state of every form, as SPEC 2.5 lists them, at every width (the worker's
`verifyAll`, using `verifyFormStates`). The starter's Contact form has 4 states:

- the order number and the wholesale section hidden;
- the order number shown;
- the wholesale section shown;
- everything shown.

The worker lays each state out by re-solving the page near its forms only (`solver.update`), then gives the
loaded page back unchanged. A page with many conditional forms still takes a while, because each state is
verified on the whole page: the e2e's 1,000-block random page has 46 states.

The previews check less. Each option in the layout picker and each live-drag frame is verified only as drawn,
with `scope: 'drawn'` on the worker's `verify` request. Checking all 46 states for every option would take
minutes on that page. The page you keep is still checked in every state by Verify.

Each state is the solver's layout of the projection, so moving between states never overlaps, clips, leaves
the grid or leaves dead space. Past 4096 combinations the verifier checks the fallback states that SPEC 2.5
names. The editor's limits stay far below that: 16 entries and 4 checks per condition.

## Preview and Download

A form is a real form, built in `apps/editor/src/export/liveForm.ts`:

- text types get inputs typed as email, tel, number or date; long text gets a textarea; a list gets a select;
- buttons and several choices get radios and checkboxes, labelled "Question: option";
- yes/no gets two toggle buttons.

The page starts in the state of the empty answers. When an answer changes which entries are shown:

1. The runtime re-solves the page for the new state (`formRuntime.ts`), keeping one solve per state.
2. It redraws the page and keeps the focus and caret where they were.
3. It moves each box from where it was to where it now is in 180 ms. There is no motion when the visitor prefers
   reduced motion (`flip.ts`).

`#page` carries the state as `data-form-state`. Answers are kept per page while you browse the preview.

Send checks the shown questions that must be answered. A hidden question is never asked for, even when it is
required. Missing answers are outlined in the accent colour and marked `aria-invalid`, focus goes to the first
one, and the page stays where it is.

When every shown required question is answered, Send records the shown, non-empty answers and goes to Thank you.
Hidden answers are dropped, even if they were typed before the question was hidden. Nothing leaves the browser
(the POC rule): the record is only kept in `window.lpSent`, for the e2e.

## The starter

Contact's form "Send us a note" asks for:

- Name and Email, both required;
- "What's it about?" (Order, Wholesale or Other), required;
- the Order number, shown when the topic is Order;
- a Wholesale section with Company (required) and Kilos a month, shown when the topic is Wholesale;
- a Message.

## Tests

- `apps/editor/test/forms.test.ts` and `form-states.test.ts`:
  - legacy forms read as fields and keep their bytes;
  - the condition evaluator, including chains, and checks on later fields refused;
  - the editor's edits and badges, and the projection of a state;
  - the 4 states the worker verifies for the starter, the drawn-only scope of previews, and the loaded page left
    unchanged by the check;
  - what is submitted, and which required questions are missing.
- `packages/layout-verify/test` covers the verifier's own evaluator, its state enumeration and its fallback past
  the bound. `packages/layout/test` covers the solver's input rules for forms.
- `yarn layout:fuzz` generates forms of every field type, with sections and conditions. It lays out each form's
  states and verifies the page in each one (docs/layout/FUZZ-REPORT.md).
- `e2e/builder-07-forms.cjs` runs on the starter's Contact form:
  1. It builds a section shown when the topic is Other, checks its badge and Verify, and tries answers on the
     canvas.
  2. It checks that undo and redo are one step each and that a reload keeps the section.
  3. In Preview at 1440, 820 and 390 it shows and hides the section by answering. Each drawn state passes the
     verifier's CLI with 0 violations.
  4. It checks that Send asks only for shown required questions, and that a hidden order number is not sent.

  Its screenshots are in `docs/layout/e2e-screenshots/builder-07-forms/`. `before-01a64cd-editor.png` is the same
  page before forms had conditions.
