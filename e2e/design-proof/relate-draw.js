/*
 * Design proof, part 6 (runs in the editor tab): draws the relationships of part 5. The overview shows nesting
 * (d0 page, d1 section, d2 row, d3 block) and every sibling pair's ratio on its gutter; the focus view highlights
 * one block and draws lines to its siblings, its parents and its children (d4 parts) with their ratio labels.
 * Green: a governed relationship holds; red: it is broken; grey: not governed (SPEC 11), with the reason.
 */
(() => {
  const dp = (window.__dp = window.__dp || {});
  const { el, line, GREEN, RED, GREY } = dp.ui;
  const DEPTH = ['#4b5563', '#7c3aed', '#0d9488', '#2563eb', '#db2777'];
  const NAME = ['page', 'section', 'row', 'block', 'part'];
  const SIB = '#ea580c';
  const FONT = 'Inter,system-ui';
  const worst = (checks) => (checks.some((c) => !c.ok) ? RED : checks.length && checks.every((c) => c.grey) ? GREY : GREEN);

  function tag(p, x, y, text, bg, k) {
    return el(p, `left:${x}px;top:${y}px;padding:${1 * k}px ${4 * k}px;background:${bg};color:#fff;font:600 ${10 * k}px/1.3 ${FONT};white-space:nowrap`, text);
  }

  function frame(p, r, depth, k, css = '') {
    const width = (depth === 3 ? 3 : 1.5) * k;
    return el(p, `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;border:${width}px ${depth >= 3 ? 'solid' : 'dashed'} ${DEPTH[depth]};${css}`);
  }

  /** A white label of checks, its centre at (x, y) unless `anchor` says otherwise. */
  function chip(p, x, y, title, checks, k, anchor = 'center') {
    const node = el(p, `left:${x}px;top:${y}px;max-width:${300 * k}px;padding:${2 * k}px ${5 * k}px;background:rgba(255,255,255,.95);border:${1 * k}px solid ${worst(checks)};border-radius:${4 * k}px;font:${10.5 * k}px/1.35 ${FONT};color:#111;white-space:nowrap`);
    if (title) {
      const head = document.createElement('div');
      head.style.fontWeight = '700';
      head.textContent = title;
      node.appendChild(head);
    }
    checks.forEach((c) => line(node, c));
    if (anchor === 'center') node.style.transform = 'translate(-50%, -50%)';
    return node;
  }

  function svg(p, w, h) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('width', w);
    s.setAttribute('height', h);
    s.style.cssText = 'position:absolute;left:0;top:0;overflow:visible';
    p.appendChild(s);
    return s;
  }

  function link(s, a, b, colour, k) {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    [['x1', a[0]], ['y1', a[1]], ['x2', b[0]], ['y2', b[1]]].forEach(([n, v]) => l.setAttribute(n, v));
    l.setAttribute('stroke', colour);
    l.setAttribute('stroke-width', 2 * k);
    l.setAttribute('stroke-dasharray', `${6 * k} ${3 * k}`);
    s.appendChild(l);
  }

  const centre = (r) => [r.x + r.w / 2, r.y + r.h / 2];

  function plane(root, m, design, height) {
    const page = document.querySelector('[data-testid=page]');
    const content = page.querySelector('.lp-content').getBoundingClientRect();
    const at = { left: page.getBoundingClientRect().left + scrollX, right: page.getBoundingClientRect().right + scrollX, top: content.top + scrollY };
    const p = el(root, `left:${at.left}px;top:${at.top}px;width:${design.w}px;height:${height}px;transform:scale(${m.scale});transform-origin:0 0`);
    return { p, at, k: 1 / m.scale };
  }

  function start() {
    document.getElementById('dp-overlay')?.remove();
    const root = el(document.body, 'left:0;top:0;width:0;height:0;z-index:2147483000;pointer-events:none');
    root.id = 'dp-overlay';
    return root;
  }

  /** The side card: titled groups of checks. Returns its bottom in document px. */
  function card(root, x, y, width, title, sections) {
    const box = el(root, `left:${x}px;top:${y}px;width:${width}px;padding:10px 12px;background:#fff;border:1px solid #d1d5db;border-radius:8px;font:12px/1.45 ${FONT};color:#1f2937`);
    const head = document.createElement('div');
    head.style.cssText = 'font:700 14px/1.3 Inter,system-ui;color:#111';
    head.textContent = title;
    box.appendChild(head);
    sections.forEach(([name, checks, colour]) => {
      const h = document.createElement('div');
      h.style.cssText = `font-weight:700;margin-top:8px;color:${colour || '#111'}`;
      h.textContent = name;
      box.appendChild(h);
      checks.forEach((c) => line(box, c));
    });
    return box.getBoundingClientRect().bottom + scrollY;
  }

  function legendSections(rel, info) {
    const c = rel.counts;
    return [
      ['Result', [
        { text: `verifier: ${info.verifier}`, ok: /\b0 violations\b/.test(info.verifier) },
        { text: `rules: ${c.rules - c.ruleFails.length} of ${c.rules} hold`, ok: c.ruleFails.length === 0 },
        ...c.ruleFails.slice(0, 6).map((t) => ({ text: t, ok: false })),
        { text: `not governed: ${c.greys} measured, shown grey`, ok: true, grey: 'count' },
      ]],
      ['Not governed (grey), SPEC 11', c.reasons.map((key) => ({ text: `${key}: ${dp.relHelpers.REASONS[key]}`, ok: true, grey: key }))],
      ['Hierarchy (measured font sizes)', rel.hierarchy.checks.length ? rel.hierarchy.checks : [{ text: 'one level only', ok: true }]],
      ['Nesting', NAME.map((n, d) => ({ text: `d${d} ${n}`, ok: true }))],
    ];
  }

  function colourNesting(root) {
    const rows = [...root.querySelectorAll('div')].filter((n) => /^d\d (page|section|row|block|part)$/.test(n.textContent));
    rows.forEach((n) => { n.style.color = DEPTH[Number(n.textContent[1])]; n.style.fontWeight = '600'; });
  }

  function overviewPlane(p, m, rel, k) {
    frame(p, rel.page, 0, k);
    tag(p, 0, -16 * k, `d0 page ${rel.page.w}`, DEPTH[0], k);
    rel.sections.forEach((s) => {
      const r = { x: rel.page.x + 4, y: s.y - 6 * k, w: rel.page.w - 8, h: s.h + 12 * k };
      frame(p, r, 1, k);
      tag(p, r.x, r.y, `d1 section ${s.index} · H ${s.h}`, worst(s.checks) === RED ? RED : DEPTH[1], k);
    });
    rel.rows.forEach((r) => {
      frame(p, r, 2, k);
      tag(p, r.x + r.w, r.y, `d2 row ${r.index}`, DEPTH[2], k).style.transform = 'translateX(-100%)';
    });
    rel.boxes.forEach((b) => frame(p, b, 3, k, `border-width:${1.5 * k}px;border-color:${worst(b.checks) === RED ? RED : DEPTH[3]}`));
    rel.siblings.forEach((s) => {
      const a = rel.boxes.find((b) => b.id === s.a);
      const row = rel.rows[s.row];
      chip(p, a.x + a.w + (rel.boxes.find((b) => b.id === s.b).x - a.x - a.w) / 2, row.y + row.h / 2, `${s.a} ↔ ${s.b}`, s.checks, k);
    });
  }

  function rowCards(root, m, rel, at) {
    let next = at.top - 40;
    rel.rows.forEach((r) => {
      const sec = rel.sections.find((s) => s.rows[0] === r.index);
      const y = Math.max(at.top + r.y * m.scale, next);
      const parts = [[`d2 row ${r.index} · ${r.w}×${r.h}`, r.checks, DEPTH[2]]];
      if (sec) parts.unshift([`d1 section ${sec.index} · H ${sec.h}`, sec.checks, DEPTH[1]]);
      const bottom = card(root, at.right + 20, y, 420, '', parts);
      next = bottom + 6;
    });
    return next;
  }

  dp.drawRelOverview = (m, rel, design, info) => {
    const root = start();
    const height = rel.page.h;
    const { p, at, k } = plane(root, m, design, height);
    overviewPlane(p, m, rel, k);
    const legend = card(root, at.left - 360, at.top - 40, 340, `${info.heuristic} · ${design.w} px · relationships`, [
      ...legendSections(rel, info),
      ['d0 page', rel.page.checks, DEPTH[0]],
    ]);
    colourNesting(root);
    return Math.ceil(Math.max(legend, rowCards(root, m, rel, at)));
  };

  dp.relDraw = { start, plane, frame, tag, chip, svg, link, centre, card, legendSections, colourNesting, worst, DEPTH, NAME, SIB };
})();
