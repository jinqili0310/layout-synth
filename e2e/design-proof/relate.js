/*
 * Design proof, part 5 (runs in the editor tab): relationships between measured boxes, split as SPEC 11 does.
 * Governed relationships are rules that pass or fail (red): sibling widths r^k within ±2% at 8+ columns, a box's
 * share of its row, tops, heights, first baselines, gutters, measured margins, each row's edges on its own columns or
 * its lane's ratio guide,
 * children inside their box on its line grid, heading steps on the type scale. The others are measured and shown
 * grey with the reason SPEC 11 gives (`grey: key` into REASONS); they cannot fail.
 */
(() => {
  const dp = (window.__dp = window.__dp || {});
  const { fmt } = dp.helpers;
  const SUP = ['', '', '²', '³', '⁴'];
  const TOL = 0.02;
  const REASONS = {
    viewport: 'content : page is viewport-derived, C = min(w − 2m, Cmax) (3.2)',
    lane: "a lane's share of the content is fixed for feasibility (3.3)",
    heights: 'row and section heights follow content: lines × L, image aspect (4, 6.5)',
    words: "a text run's share of its box is set by its line breaks (4.3)",
    marks: 'decorations are renderer-fixed marks, em- or line-based (2.5)',
    phone: 'sibling ratios start at 8 columns; 4-column rows are chosen by fit (3.6)',
  };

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

  /** A measured relationship no heuristic sets (SPEC 11): shown with its nearest power, never failed. */
  function grey(label, q, reason, design) {
    const r = rate(label, q, design);
    const text = r.ok ? r.text.replace(/ ✓$/, '') : `${label} = ${fmt(q)}`;
    return { text: `${text} · not governed`, ok: true, grey: reason };
  }

  /** The first line's baseline of a typed box, from a zero-size inline-block probe (its bottom sits on it). */
  function baseline(box, frame, scale) {
    const runs = [...box.el.querySelectorAll('.lp-line, .lc-line, .lc-chip, .lc-display')].filter((n) => n.textContent.trim());
    const line = runs.sort((p, q) => p.getBoundingClientRect().top - q.getBoundingClientRect().top)[0];
    if (!line) return undefined;
    const probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    line.appendChild(probe);
    const y = Math.round((probe.getBoundingClientRect().bottom - frame.top) / scale * 10) / 10;
    probe.remove();
    return y;
  }

  /** Adjacent widths: a rule at 8+ columns (SPEC 3.6, ratio.siblings), grey at 4. */
  function widthRatio(a, b, design) {
    const label = `${a.id}:${b.id} W ${a.w}:${b.w}`;
    const q = Math.max(a.w, b.w) / Math.min(a.w, b.w);
    if (design.tier.columns < 8) return grey(label, q, 'phone', design);
    const { k, ok } = dp.helpers.powerOf(a.w, b.w, design);
    return { text: ok ? `${label} = ${fmt(q)} = ${dp.helpers.powerName(k, design)} ±2% ✓` : `${label} = ${fmt(q)}, not r^k ±2% ✗`, ok, q, k };
  }

  function sibling(a, b, row, design, ctx) {
    const ba = baseline(a, ctx.frame, ctx.scale);
    const bb = baseline(b, ctx.frame, ctx.scale);
    const checks = [
      widthRatio(a, b, design),
      rule(`gutter ${b.x - a.x - a.w} = ${design.tier.gutter}`, b.x - a.x - a.w === design.tier.gutter),
      rule(`tops ${a.y} = ${b.y}, H ${a.h} = ${b.h}`, a.y === b.y && a.h === b.h),
    ];
    if (ba !== undefined && bb !== undefined) {
      const ok = Math.abs(ba - bb) < 0.5;
      checks.push({ text: ok ? `first baselines ${ba} = ${bb} ✓` : `first baselines ${ba} ≠ ${bb} (Δ ${fmt(Math.abs(ba - bb), 1)}) ✗`, ok });
    } else {
      checks.push(rule(`bottoms ${a.y + a.h} = ${b.y + b.h} (no shared text line)`, a.y + a.h === b.y + b.h));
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

  function pageRelations(design, height, rows) {
    const C = design.grid.contentWidth;
    return {
      depth: 0, x: 0, y: 0, w: design.w, h: height,
      checks: [
        dp.helpers.margins(rows.map((r) => r.boxes), design),
        grey(`content/page W ${C}/${design.w}`, C / design.w, 'viewport', design),
      ],
    };
  }

  function sectionRelations(secs, height, design) {
    return secs.map((s, i) => ({
      ...s, depth: 1,
      checks: [grey(`section/page H ${s.h}/${height}`, s.h / height, 'heights', design), ...(i ? [grey(`H ${s.h} : prev ${secs[i - 1].h}`, s.h / secs[i - 1].h, 'heights', design)] : [])],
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
      const checks = [grey(`row/content W ${width}/${C}`, width / C, 'lane', design), grey(`row/section H ${row.h}/${sec.h}`, row.h / sec.h, 'heights', design)];
      const own = dp.helpers.rowEdges(row.boxes, design);
      if (i) {
        const shared = [...edges(row)].filter((x) => edges(rows[i - 1]).has(x)).sort((p, q) => p - q);
        checks.push(grey(`H ${row.h} : prev ${rows[i - 1].h}`, row.h / rows[i - 1].h, 'heights', design));
        checks.push({ ...own, text: `edges shared with row ${i - 1}: ${shared.length ? shared.join(', ') : 'none'}; ${own.text}` });
      } else {
        checks.push(own);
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
      const why = list.some((m) => m.text) ? 'words' : 'marks';
      const checks = fills ? [rule(`${role} fills its parent exactly`, true)] : [grey(`${role}/block W ${u.w}/${box.w}`, u.w / box.w, why, design), grey(`${role}/block H ${u.h}/${box.h}`, u.h / box.h, why, design)];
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
      { text: `padding T ${em(pad.t)} R ${em(pad.r)} B ${em(pad.b)} L ${em(pad.l)} · not governed`, ok: true, grey: text.length ? 'words' : 'marks' },
      grey(`text/block H ${t.h}/${box.h}`, t.h / box.h, 'words', design),
    ];
    return { depth: 4, pad, groups: groups(all, box, design), checks };
  }

  /**
   * SPEC 11: a box's share of its row's widths follows from the sibling ratios, r^(k_i) / Σ r^(k_j). A box alone in
   * its row has no siblings; it must cover one of the model's lanes (SPEC 3.3), edge for edge.
   */
  function share(box, row, siblings, design) {
    const sum = row.boxes.reduce((t, b) => t + b.w, 0);
    const label = `box/Σ row W ${box.w}/${sum} = ${fmt(box.w / sum, 3)}`;
    if (row.boxes.length === 1) {
      const lane = dp.helpers.laneOf({ boxes: [box] }, design);
      const text = lane ? `${box.id} alone: W ${box.w} = ${lane.name} lane ${lane.left}..${lane.right} of the model` : `${box.id} alone: ${box.x}..${box.x + box.w} is no lane of the model`;
      return rule(text, lane !== undefined);
    }
    if (design.tier.columns < 8) return { text: `${label} · not governed`, ok: true, grey: 'phone' };
    const pairs = siblings.filter((s) => s.row === row.index).map((s) => s.checks[0]);
    const ok = pairs.every((c) => c.ok);
    return { text: `${label} ${ok ? 'follows from the sibling ratios ✓' : '✗ siblings not r^k'}`, ok };
  }

  /** A box in a row of several fills the row's measured band, its top to the lowest bottom of its boxes. */
  function bandHeight(box, row) {
    if (row.boxes.length === 1) return [];
    const band = Math.max(...row.boxes.map((b) => b.y + b.h)) - row.y;
    return [rule(`box/row band H ${box.h}/${band} = 1`, box.y === row.y && box.h === band)];
  }

  function boxRelations(box, row, siblings, ctx, design) {
    const checks = [share(box, row, siblings, design), ...bandHeight(box, row)];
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
    const boxes = m.rows.flatMap((row) => row.boxes.map((b) => boxRelations(b, row, siblings, ctx, design)));
    const rel = { page: pageRelations(design, height, m.rows), sections: secs, rows, siblings, boxes, hierarchy: hierarchy(m.boxes, byId, design) };
    const all = [rel.page, ...secs, ...rows, ...siblings, ...boxes, ...boxes.map((b) => b.children).filter(Boolean), ...boxes.flatMap((b) => (b.children ? b.children.groups : [])), rel.hierarchy].flatMap((x) => x.checks);
    const greys = all.filter((c) => c.grey);
    rel.counts = {
      rules: all.length - greys.length, ruleFails: all.filter((c) => !c.ok).map((c) => c.text),
      greys: greys.length, reasons: [...new Set(greys.map((c) => c.grey))],
    };
    return rel;
  };

  dp.relPlain = (rel) => JSON.parse(JSON.stringify(rel, (key, v) => (key === 'el' ? undefined : v)));
  dp.relHelpers = { power, rate, share, bandHeight, REASONS };
})();
