/*
 * Design proof, part 4 (runs in the editor tab): the legend (heuristic, width, tier, grid, verifier, totals), the
 * type and spacing scales with what the page actually uses, and the per-row notes beside the page.
 */
(() => {
  const dp = (window.__dp = window.__dp || {});
  const { el, line, RED } = dp.ui;
  const fmt = (x, d = 3) => Number(x.toFixed(d)).toString();
  const FONT = 'font:12px/1.45 Inter,system-ui;color:#1f2937';

  function heading(box, text) {
    const node = document.createElement('div');
    node.style.cssText = 'font-weight:700;margin-top:8px;color:#111';
    node.textContent = text;
    box.appendChild(node);
  }

  function typeLadder(box, m, design) {
    const used = new Set(m.boxes.map((b) => b.font).filter((x) => x !== undefined));
    heading(box, `Type scale: round(16·${design.symbol}ᵏ), measured sizes ●`);
    design.typeScale.forEach((size, k) => {
      const exact = 16 * design.ratio ** k;
      const ratio = k ? ` · ÷prev ${fmt(size / design.typeScale[k - 1])}` : '';
      const ok = Math.abs(exact - size) <= 0.5;
      line(box, { ok, text: `${used.has(size) ? '●' : '○'} k=${k}: ${size}px = round(${fmt(exact, 2)})${ratio} ${ok ? '✓' : '✗'}` });
    });
    const steps = [...used].sort((a, b) => a - b);
    const off = steps.filter((s) => !design.typeScale.includes(s));
    if (off.length) line(box, { ok: false, text: `✗ sizes off the scale: ${off.join(', ')}` });
    const ks = steps.map((s) => design.typeScale.indexOf(s)).filter((k) => k >= 0);
    const ratios = ks.slice(1).map((k, i) => (design.typeScale[k] / design.typeScale[ks[i]]) ** (1 / (k - ks[i])));
    if (ratios.length) {
      const ok = ratios.every((q) => Math.abs(q - design.ratio) < 0.02);
      line(box, { ok, text: `used steps ${steps.join(' → ')}: ratio per step ${ratios.map((q) => fmt(q)).join(', ')} ≈ ${design.symbol} ${fmt(design.ratio)} ${ok ? '✓' : '✗'}` });
    }
  }

  function spacing(box, m, design) {
    heading(box, 'Spacing scale (gaps, gutter, margin) ●');
    const t = design.tier;
    const gaps = m.rows.map((r) => r.gapAbove).filter((g) => g > 0);
    const gutters = m.rows.flatMap((r) => r.gaps ?? []);
    const used = new Set([...gaps, ...gutters]);
    line(box, { ok: true, text: design.spacing.map((s) => `${used.has(s) ? '●' : '○'}${s}`).join(' ') });
    const off = [...used].filter((s) => !design.spacing.includes(s));
    line(box, { ok: off.length === 0, text: off.length ? `✗ off the scale: ${off.join(', ')}` : 'every measured gap and gutter is a member ✓' });
    line(box, { ok: true, text: `margin ${t.margin} (smallest ≥ tier target) · gutter ${t.gutter} · rowGap ${t.rowGap} · sectionGap ${t.sectionGap} · baseline ${design.b}` });
  }

  function gridLines(box, m, design) {
    heading(box, `Grid: ${design.tier.columns} columns (${design.tier.minWidth}–${design.tier.maxWidth} px)`);
    const g = design.grid;
    const full = m.rows.find((r) => (r.lane ?? '').includes('full'));
    const left = full ? full.boxes[0].x : undefined;
    line(box, { ok: true, text: `C = min(${design.w} − 2·${design.tier.margin}, ${design.maxContentWidth}) = ${g.contentWidth}, x₀ = ⌊(w − C)/2⌋ = ${g.x0}` });
    if (left !== undefined) line(box, { ok: left === g.x0, text: `measured full-lane left ${left}, width ${g.lanes.full.right - left} ${left === g.x0 ? '✓' : '✗'}` });
    const lanes = Object.entries(g.lanes).map(([n, l]) => `${n} ${l.right - l.left}`).join(' · ');
    line(box, { ok: true, text: `lanes: ${lanes}` });
    line(box, { ok: true, text: `image cap(w) = ${design.imageCap}` });
  }

  function totals(box, m, info) {
    const bad = m.failed.length;
    line(box, { ok: /\b0 violations\b/.test(info.verifier), text: `verifier: ${info.verifier}` }, 'font-weight:600');
    line(box, { ok: m.complete, text: `${m.boxes.length} of ${m.blocks} blocks drawn${m.complete ? ' ✓' : ' ✗'}` });
    line(box, { ok: bad === 0, text: `measured checks: ${m.passed} ✓, ${bad} ✗` }, 'font-weight:600');
    m.failed.slice(0, 8).forEach((c) => line(box, c));
    if (info.presets) line(box, { ok: info.presets === 'equal', text: `presets.json = SPEC 3.5 formulas: ${info.presets === 'equal' ? '✓' : info.presets}` });
  }

  dp.legend = (root, m, design, info, at, options) => {
    const css = options.compact
      ? 'position:fixed;left:12px;bottom:12px;width:330px;'
      : `left:${at.left - 360}px;top:${at.top - 40}px;width:340px;`;
    const box = el(root, `${css}padding:10px 12px;background:#fff;border:1px solid #d1d5db;border-radius:8px;${FONT}`);
    const title = document.createElement('div');
    title.style.cssText = 'font:700 14px/1.3 Inter,system-ui;color:#111';
    title.textContent = `${info.heuristic} · viewport ${design.w} px`;
    box.appendChild(title);
    if (info.banner) line(box, info.banner, 'font-weight:700');
    totals(box, m, info);
    if (!options.compact) {
      gridLines(box, m, design);
      typeLadder(box, m, design);
      spacing(box, m, design);
      heading(box, 'Key');
      line(box, { ok: true, text: 'green = measured and as SPEC says' });
      line(box, { ok: false, text: 'red = measured value differs from SPEC' });
      line(box, { ok: true, soft: true, text: 'amber = a cost preference, not a rule' });
      line(box, { ok: true, grey: 'key', text: 'grey = not governed by the heuristic (SPEC 11)' });
    }
    return box.getBoundingClientRect().bottom + scrollY;
  };

  dp.rowNotes = (root, m, at) => {
    let next = at.top;
    m.rows.forEach((row, i) => {
      const y = at.top + row.y * m.scale;
      const top = Math.max(y, next);
      const box = el(root, `left:${at.right + 20}px;top:${top}px;width:400px;padding:4px 8px;background:#fff;border-left:3px solid ${row.checks.concat(row.boxes.flatMap((b) => b.checks)).some((c) => !c.ok) ? RED : '#15803d'};font:11px/1.4 Inter,system-ui`);
      el(root, `left:${at.right}px;top:${y}px;width:${20}px;height:${Math.max(1, top - y + 8)}px;border-top:1px solid #9ca3af;border-right:1px solid #9ca3af`);
      const head = document.createElement('div');
      head.style.cssText = 'font-weight:700;color:#111';
      head.textContent = `row ${i} · y ${row.y} · ${row.boxes.map((b) => `${b.kind} ${b.id}`).join(' | ')}`;
      box.appendChild(head);
      row.checks.forEach((c) => line(box, c));
      row.boxes.forEach((b) => b.checks.filter((c) => !/^edges/.test(c.text) || !c.ok).forEach((c) => line(box, { ...c, text: `${b.id}: ${c.text}` })));
      next = box.getBoundingClientRect().bottom + scrollY + 4;
    });
    return next;
  };

})();
