/*
 * Design proof, part 5 (runs in the editor tab): relationships between measured boxes. Rules (SPEC) are checks
 * that pass or fail: sibling tops, heights and baselines, gutters, centred margins, composite marks on the line
 * grid and inside their box, heading steps on the type scale. Ratios (widths of siblings, a child's share of its
 * parent, consecutive row and section heights) are rated against the nearest power of the heuristic's ratio
 * r^k within ±2%; SPEC does not require them, so a mismatch is drawn red (`rel: true`) and counted, never failed.
 */
(() => {
  const dp = (window.__dp = window.__dp || {});
  const { fmt } = dp.helpers;
  const SUP = ['', '', '²', '³', '⁴'];
  const TOL = 0.02;

  function power(k, design) {
    const s = /[:/]/.test(design.symbol) ? `(${design.symbol})` : design.symbol;
    if (k === 0) return `${s}⁰`;
    return k > 0 ? `${s}${SUP[k]}` : `1/${s}${SUP[-k]}`;
  }

  /** A ratio rated against r^k, k in -4..4: { text, ok, rel }. */
  function rate(label, q, design) {
    const k = Math.max(-4, Math.min(4, Math.round(Math.log(q) / Math.log(design.ratio))));
    const want = design.ratio ** k;
    const err = q / want - 1;
    const ok = Math.abs(err) < TOL;
    const off = Math.abs(err) < 0.0005 ? '' : ` ${err > 0 ? '+' : '−'}${fmt(Math.abs(err) * 100, 1)}%`;
    const text = ok ? `${label} = ${fmt(q)} ≈ ${power(k, design)}${off} ✓` : `${label} = ${fmt(q)} ≠ r^k, nearest ${power(k, design)} = ${fmt(want)} (${off.trim()}) ✗`;
    return { text, ok, rel: true, q, k };
  }

  const rule = (text, ok) => ({ text: `${text} ${ok ? '✓' : '✗'}`, ok });

  /** The first line's baseline of a typed box, from a zero-size inline-block probe (its bottom sits on it). */
  function baseline(box, frame, scale) {
    const line = box.el.querySelector('.lp-line, .lc-line, .lc-display');
    if (!line) return undefined;
    const probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    line.appendChild(probe);
    const y = Math.round((probe.getBoundingClientRect().bottom - frame.top) / scale * 10) / 10;
    probe.remove();
    return y;
  }

  /** Column index span [first, last] of a box. */
  function span(box, design) {
    return [design.grid.L.indexOf(box.x), design.grid.R.indexOf(box.x + box.w)];
  }

  /** COST harmony of two adjacent spans: 0 when 1:1 or the preset's p:q. */
  function harmony(a, b, design) {
    const [p, q] = design.split;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    return Math.min(Math.floor((1000 * (hi - lo)) / lo), Math.floor((1000 * Math.abs(hi * q - lo * p)) / (lo * q)));
  }

  /** Equal first baselines are a relationship SPEC does not require (it only puts row tops on the grid), so a miss is red, not a failure. */
  function lineUp(ba, bb) {
    const ok = Math.abs(ba - bb) < 0.5;
    return { text: ok ? `first baselines ${ba} = ${bb} ✓` : `first baselines ${ba} ≠ ${bb} (Δ ${Math.round(Math.abs(ba - bb) * 10) / 10}) ✗`, ok, rel: true };
  }

  function sibling(a, b, row, design, ctx) {
    const [sa, sb] = [span(a, design), span(b, design)].map(([f, l]) => l - f + 1);
    const cost = harmony(sa, sb, design);
    const ba = baseline(a, ctx.frame, ctx.scale);
    const bb = baseline(b, ctx.frame, ctx.scale);
    const checks = [
      rate(`${a.id}:${b.id} W ${a.w}:${b.w}`, Math.max(a.w, b.w) / Math.min(a.w, b.w), design),
      { text: `spans ${sa}:${sb} cols, harmony ${cost}${cost === 0 ? ' ✓' : ` (prefers 1:1 or ${design.split.join(':')}) ✗`}`, ok: cost === 0, rel: true },
      rule(`gutter ${b.x - a.x - a.w} = ${design.tier.gutter}`, b.x - a.x - a.w === design.tier.gutter),
      rule(`tops ${a.y} = ${b.y}, H ${a.h} = ${b.h}`, a.y === b.y && a.h === b.h),
    ];
    if (ba !== undefined && bb !== undefined) {
      const same = a.font === b.font;
      checks.push(same ? lineUp(ba, bb) : rate(`fonts ${a.font}:${b.font}`, Math.max(a.font, b.font) / Math.min(a.font, b.font), design));
    } else {
      checks.push(rule(`bottoms ${a.y + a.h} = ${b.y + b.h}`, a.y + a.h === b.y + b.h));
    }
    return { a: a.id, b: b.id, row: row.index, checks };
  }

  /** Sections: a heading row starts one; rows before the first heading form section 0. */
  function sections(rows) {
    const out = [];
    rows.forEach((row) => {
      if (!out.length || row.boxes[0].kind === 'heading') out.push({ rows: [] });
      out[out.length - 1].rows.push(row);
    });
    return out.map((s, i) => {
      const first = s.rows[0];
      const last = s.rows[s.rows.length - 1];
      return { index: i, y: first.y, h: last.y + last.h - first.y, rows: s.rows.map((r) => r.index), title: first.boxes[0].id };
    });
  }

  function pageRelations(design, height) {
    const { contentWidth: C, x0 } = design.grid;
    const right = design.w - x0 - C;
    return {
      depth: 0, x: 0, y: 0, w: design.w, h: height,
      checks: [
        rule(`margins ${x0} | ${right}, x₀ = ⌊(w − C)/2⌋`, x0 === Math.floor((design.w - C) / 2)),
        rate(`content/page W ${C}/${design.w}`, C / design.w, design),
      ],
    };
  }

  function sectionRelations(secs, height, design) {
    return secs.map((s, i) => ({
      ...s, depth: 1,
      checks: [rate(`section/page H ${s.h}/${height}`, s.h / height, design), ...(i ? [rate(`H ${s.h} : prev ${secs[i - 1].h}`, s.h / secs[i - 1].h, design)] : [])],
    }));
  }

  function edges(row) {
    return new Set(row.boxes.flatMap((b) => [b.x, b.x + b.w]));
  }

  function rowRelations(rows, secs, design) {
    const C = design.grid.contentWidth;
    return rows.map((row, i) => {
      const sec = secs.find((s) => s.rows.includes(row.index));
      const left = row.boxes[0].x;
      const width = row.boxes[row.boxes.length - 1].x + row.boxes[row.boxes.length - 1].w - left;
      const checks = [rate(`row/content W ${width}/${C}`, width / C, design), rate(`row/section H ${row.h}/${sec.h}`, row.h / sec.h, design)];
      if (i) {
        const shared = [...edges(row)].filter((x) => edges(rows[i - 1]).has(x)).sort((p, q) => p - q);
        checks.push(rate(`H ${row.h} : prev ${rows[i - 1].h}`, row.h / rows[i - 1].h, design));
        checks.push(rule(`edges shared with row ${i - 1}: ${shared.length ? shared.join(', ') : 'none'}; all on columns`, [...edges(row)].every((x) => design.grid.L.includes(x) || design.grid.R.includes(x))));
      }
      return { index: row.index, depth: 2, x: left, y: row.y, w: width, h: row.h, section: sec.index, checks };
    });
  }

  /** A node's rect in its box; a text line is measured by its glyphs (a Range), not its block. */
  function rectIn(n, r, scale) {
    const range = document.createRange();
    range.selectNodeContents(n);
    const g = range.getBoundingClientRect();
    const b = n.getBoundingClientRect();
    const c = n.classList.contains('lp-line') ? { left: g.left, width: g.width, top: b.top, height: b.height } : b;
    return { x: Math.round((c.left - r.left) / scale), y: Math.round((c.top - r.top) / scale), w: Math.round(c.width / scale), h: Math.round(c.height / scale) };
  }

  /** The children (depth 4) of a box: composite marks, or a text box's lines, grouped by role into parts. */
  function childMarks(box, scale) {
    const r = box.el.getBoundingClientRect();
    const composite = box.el.classList.contains('lp-composite');
    const nodes = [...box.el.querySelectorAll(composite ? '.lc' : '.lp-line')];
    return nodes.map((n) => {
      const cls = composite ? n.className.replace(/^lc\s+/, '') : 'lp-line';
      const role = composite ? cls.split(' ').filter((c) => !/^lc-(line|chip|display)$/.test(c))[0] || cls.split(' ')[0] : 'lines';
      return { cls, role: role.replace(/^lc-/, ''), text: !composite || /\blc-(line|chip|display)\b/.test(cls), line: !composite || /\blc-(line|display)\b/.test(cls), ...rectIn(n, r, scale) };
    }).filter((m) => m.w > 0 && m.h > 0);
  }

  function union(list) {
    const x = Math.min(...list.map((m) => m.x));
    const y = Math.min(...list.map((m) => m.y));
    return { x, y, w: Math.max(...list.map((m) => m.x + m.w)) - x, h: Math.max(...list.map((m) => m.y + m.h)) - y };
  }

  function groups(all, box, design) {
    const byRole = new Map();
    all.forEach((m) => byRole.set(m.role, [...(byRole.get(m.role) || []), m]));
    return [...byRole].slice(0, 8).map(([role, list]) => {
      const u = union(list);
      const fills = u.x <= 0 && u.y <= 0 && u.w >= box.w && u.h >= box.h;
      const checks = fills ? [rule(`${role} fills its parent exactly`, true)] : [rate(`${role}/block W ${u.w}/${box.w}`, u.w / box.w, design), rate(`${role}/block H ${u.h}/${box.h}`, u.h / box.h, design)];
      return { role, n: list.length, ...u, checks };
    });
  }

  /** Depth 4 under a typed box: padding, marks inside and on the line grid, each part's share of the box. */
  function children(box, ctx, design) {
    if (box.kind === 'image') return undefined;
    const all = childMarks(box, ctx.scale);
    const L = box.lineHeight;
    const text = all.filter((m) => m.text);
    const lines = all.filter((m) => m.line);
    const inside = all.every((m) => m.x >= -1 && m.y >= -1 && m.x + m.w <= box.w + 1 && m.y + m.h <= box.h + 1);
    const t = text.length ? union(text) : { x: 0, y: 0, w: box.w, h: box.h };
    const pad = { l: t.x, t: t.y, r: box.w - t.x - t.w, b: box.h - t.y - t.h };
    const em = (v) => `${v}=${fmt(v / box.font, 2)}em`;
    const checks = [
      rule(`${all.length} marks inside ${box.w}×${box.h}`, inside),
      rule(`${lines.length} text lines on the ${L}px line grid`, lines.every((m) => m.y % L === 0)),
      { text: `padding T ${em(pad.t)} R ${em(pad.r)} B ${em(pad.b)} L ${em(pad.l)}`, ok: true },
      rate(`text/block H ${t.h}/${box.h}`, t.h / box.h, design),
    ];
    return { depth: 4, pad, groups: groups(all, box, design), checks };
  }

  function boxRelations(box, row, rowRel, ctx, design) {
    const checks = [rate(`box/row W ${box.w}/${rowRel.w}`, box.w / rowRel.w, design), rule(`box/row H ${box.h}/${row.h} = 1`, box.h === row.h)];
    return { id: box.id, kind: box.kind, depth: 3, row: row.index, x: box.x, y: box.y, w: box.w, h: box.h, checks, children: children(box, ctx, design) };
  }

  /** h1:h2:h3:body as measured, each step a power of r (exact on the rounded type scale). */
  function hierarchy(boxes, byId, design) {
    const sizes = new Map();
    boxes.forEach((b) => {
      const block = byId.get(b.id);
      const level = b.kind === 'heading' && block ? `h${block.level}` : b.kind === 'text' ? 'body' : undefined;
      if (level && !sizes.has(level)) sizes.set(level, b.font);
    });
    const order = ['h1', 'h2', 'h3', 'body'].filter((l) => sizes.has(l));
    const steps = order.map((l) => ({ level: l, size: sizes.get(l), k: design.typeScale.indexOf(sizes.get(l)) }));
    const checks = steps.slice(1).map((s, i) => {
      const p = steps[i];
      const dk = p.k - s.k;
      const ok = p.k >= 0 && s.k >= 0 && dk >= 0;
      return { text: `${p.level}:${s.level} = ${p.size}:${s.size} = ${fmt(p.size / s.size)} = round(16·r^${p.k}):round(16·r^${s.k}) → ${power(dk, design)} ${ok ? '✓' : '✗'}`, ok };
    });
    return { steps, checks };
  }

  dp.relate = (m, design) => {
    const page = document.querySelector('[data-testid=page]');
    const ctx = { scale: m.scale, frame: { left: page.getBoundingClientRect().left, top: page.querySelector('.lp-content').getBoundingClientRect().top } };
    const { byId } = dp.helpers.docBlocks();
    m.rows.forEach((row, i) => { row.index = i; });
    const height = Math.max(...m.rows.map((r) => r.y + r.h));
    const secs = sectionRelations(sections(m.rows), height, design);
    const rows = rowRelations(m.rows, secs, design);
    const siblings = m.rows.flatMap((row) => row.boxes.slice(1).map((b, i) => sibling(row.boxes[i], b, row, design, ctx)));
    const boxes = m.rows.flatMap((row) => row.boxes.map((b) => boxRelations(b, row, rows[row.index], ctx, design)));
    const rel = { page: pageRelations(design, height), sections: secs, rows, siblings, boxes, hierarchy: hierarchy(m.boxes, byId, design) };
    const all = [rel.page, ...secs, ...rows, ...siblings, ...boxes, ...boxes.map((b) => b.children).filter(Boolean), ...boxes.flatMap((b) => (b.children ? b.children.groups : [])), rel.hierarchy].flatMap((x) => x.checks);
    rel.counts = {
      rules: all.filter((c) => !c.rel).length, ruleFails: all.filter((c) => !c.rel && !c.ok).map((c) => c.text),
      ratios: all.filter((c) => c.rel).length, ratioMatches: all.filter((c) => c.rel && c.ok).length,
    };
    return rel;
  };

  dp.relPlain = (rel) => JSON.parse(JSON.stringify(rel, (key, v) => (key === 'el' ? undefined : v)));
  dp.relHelpers = { power, rate };
})();
