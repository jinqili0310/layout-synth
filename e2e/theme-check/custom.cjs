/**
 * "Your colour" packs for the independent theme check (docs/editor/themes.md, R38). A custom pack is not in
 * themes.json: the editor derives it from one picked colour. This file shares no code with that derivation. It reads
 * the pack the page declares, from the page's own CSS: for each section colour it reads the `--lp-*` paint slots a
 * `.lp-tone-<colour>` element gets inside the page root, and inverts themes.json's schemes to recover every role.
 * A slot that maps to one role but shows two colours, or a role with no colour, is a violation, and so is every
 * themes.json contrast rule the recovered pack fails in any section colour. The DOM walk then checks the page
 * against the recovered pack exactly as against a built-in one.
 */
const colour = require('./colour.cjs');

const CUSTOM = /^custom-[0-9a-f]{6}-(light|dark)-[a-z]+$/;
const VARS = {
  bg: '--lp-bg', surface: '--lp-surface', soft: '--lp-soft', line: '--lp-line', field: '--lp-field', ink: '--lp-ink',
  muted: '--lp-muted', title: '--lp-title', accent: '--lp-accent', onAccent: '--lp-on-accent', tint: '--lp-tint',
};

/** In the page: per custom pack id, per section colour, the slot colours a probe in its root computes. */
function readSlots(arg) {
  const out = {};
  for (const root of document.querySelectorAll('.lp-page[data-theme]')) {
    const id = root.getAttribute('data-theme');
    if (!new RegExp(arg.pattern).test(id) || out[id]) continue;
    out[id] = {};
    for (const tone of arg.tones) {
      const probe = document.createElement('div');
      probe.className = `lp-tone-${tone}`;
      probe.setAttribute('data-theme-skip', '');
      probe.style.display = 'none';
      root.appendChild(probe);
      const style = getComputedStyle(probe);
      out[id][tone] = Object.fromEntries(Object.entries(arg.vars).map(([slot, name]) => [slot, style.getPropertyValue(name).trim()]));
      probe.remove();
    }
  }
  return out;
}

/** The roles a page's slots give through the schemes, and any slot that disagrees. */
function recover(themes, id, slots) {
  const roles = {};
  const problems = [];
  for (const [tone, values] of Object.entries(slots)) {
    for (const [slot, value] of Object.entries(values)) {
      const role = themes.schemes[tone][slot];
      const hex = colour.tcNormHex(value);
      if (!hex) problems.push(`${id}: slot ${slot} of ${tone} is "${value}", not a hex colour`);
      else if (roles[role] && roles[role] !== hex) problems.push(`${id}: role ${role} is ${roles[role]} and ${hex}`);
      else roles[role] = hex;
    }
  }
  for (const role of themes.roles) if (!roles[role]) problems.push(`${id}: role ${role} has no colour`);
  return { roles, problems };
}

/** Every themes.json contrast rule the roles fail, in every section colour. */
function ruleFailures(themes, id, roles) {
  const out = [];
  for (const [tone, scheme] of Object.entries(themes.schemes)) {
    for (const rule of themes.rules) {
      const [fg, bg] = [roles[scheme[rule.fg]], roles[scheme[rule.bg]]];
      if (!fg || !bg) continue;
      const ratio = colour.tcContrast(fg, bg);
      if (ratio < rule.min) out.push(`${id}/${tone}: ${rule.fg} ${fg} on ${rule.bg} ${bg} is ${ratio.toFixed(2)} < ${rule.min}`);
    }
  }
  return out;
}

/** themes.json plus the custom packs the page declares, and the violations found while recovering them. */
async function withCustomPacks(page, themes) {
  const arg = { pattern: CUSTOM.source, tones: Object.keys(themes.schemes), vars: VARS };
  const found = await page.evaluate(readSlots, arg);
  const packs = [...themes.packs];
  const violations = [];
  for (const [id, slots] of Object.entries(found)) {
    const { roles, problems } = recover(themes, id, slots);
    violations.push(...problems.map((message) => ({ kind: 'custom-pack', message })));
    violations.push(...ruleFailures(themes, id, roles).map((message) => ({ kind: 'custom-contrast', message })));
    if (problems.length === 0) packs.push({ id, roles });
  }
  return { themes: { ...themes, packs }, violations, custom: Object.fromEntries(packs.filter((p) => found[p.id]).map((p) => [p.id, p.roles])) };
}

module.exports = { withCustomPacks };
