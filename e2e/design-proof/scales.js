/*
 * Design proof, part 2b (runs in the editor tab): the page-wide scale checks the legend shows, counted with every
 * other measured check so the legend cannot disagree with the totals. Every used font size is an entry of the type
 * scale, with its index k never falling from body to h3, h2 and h1 (SPEC 3.5; as relate.js's hierarchy, equal
 * sizes share k where the tier caps the headings); every measured gap and gutter is on the spacing scale; a
 * full-lane row starts at x₀.
 */
(() => {
  const dp = (window.__dp = window.__dp || {});
  const ORDER = ['body', 'h3', 'h2', 'h1'];

  function levelOf(box, byId) {
    const block = byId.get(box.id);
    return box.kind === 'heading' && block ? `h${block.level}` : 'body';
  }

  /** The used sizes in level order, body first; a level drawn at several sizes lists each, smallest first. */
  function ladder(boxes, byId, design) {
    const sizes = new Map(ORDER.map((l) => [l, new Set()]));
    boxes.filter((b) => b.font !== undefined).forEach((b) => sizes.get(levelOf(b, byId)).add(b.font));
    return ORDER.flatMap((level) => [...sizes.get(level)].sort((p, q) => p - q).map((size) => ({ level, size, k: design.typeScale.indexOf(size) })));
  }

  /** SPEC 3.5: each used size is a type-scale entry, and k does not fall along body → h3 → h2 → h1. */
  function typeLadder(boxes, byId, design) {
    const steps = ladder(boxes, byId, design);
    if (!steps.length) return [];
    const off = steps.filter((s) => s.k < 0);
    const on = steps.filter((s) => s.k >= 0);
    const falls = on.slice(1).filter((s, i) => s.k < on[i].k);
    const path = steps.map((s) => `${s.level} ${s.size}${s.k >= 0 ? ` k${s.k}` : ' ∉'}`).join(' → ');
    return [
      { text: off.length ? `✗ sizes off the type scale: ${off.map((s) => `${s.level} ${s.size}`).join(', ')}` : 'every used size is a type-scale entry ✓', ok: off.length === 0 },
      { text: `${path}: k ${falls.length ? `falls at ${falls.map((s) => s.level).join(', ')} ✗` : 'never falls ✓'}`, ok: falls.length === 0 },
    ];
  }

  /** The measured vertical gaps (above every row but the first) and gutters. */
  function spacingUsed(rows) {
    return new Set([...rows.map((r) => r.gapAbove).filter((g) => g > 0), ...rows.flatMap((r) => r.gaps ?? [])]);
  }

  function spacingCheck(rows, design) {
    const off = [...spacingUsed(rows)].filter((s) => !design.spacing.includes(s));
    return { text: off.length ? `✗ gaps or gutters off the spacing scale: ${off.join(', ')}` : 'every measured gap and gutter is on the spacing scale ✓', ok: off.length === 0 };
  }

  /** SPEC 3.2: the left edge of the first full-lane row, if any, is x₀. */
  function gridCheck(rows, design) {
    const full = rows.find((r) => (r.lane ?? '').includes('full'));
    if (!full) return [];
    const left = full.boxes[0].x;
    const ok = left === design.grid.x0;
    return [{ text: `measured full-lane left ${left} = x₀ ${design.grid.x0}, width ${design.grid.lanes.full.right - left} ${ok ? '✓' : '✗'}`, ok }];
  }

  /** The scale checks of a measured page: { type, spacing, grid }, each a list of { text, ok }. */
  dp.scaleChecks = (boxes, rows, byId, design) => ({
    type: typeLadder(boxes, byId, design),
    spacing: [spacingCheck(rows, design)],
    grid: gridCheck(rows, design),
  });
  dp.scaleHelpers = { spacingUsed, typeLadder };
})();
