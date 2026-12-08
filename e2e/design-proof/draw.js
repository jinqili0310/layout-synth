/*
 * Design proof, part 3 (runs in the editor tab): draws a measurement over the canvas. A plane in page px, scaled
 * like the page, carries the column guides, box outlines and labels, gutter and gap dimensions; a column left of
 * the page holds the legend and the scales, one right of it the checks of each row. Green passes, red fails,
 * amber is a preference.
 */
(() => {
  const dp = (window.__dp = window.__dp || {});
  const GREEN = '#15803d';
  const RED = '#dc2626';
  const AMBER = '#b45309';
  const GREY = '#6b7280';
  const BLUE = 'rgba(37, 99, 235, 0.55)';
  const GUIDE = 'rgba(234, 88, 12, 0.8)';
  const color = (c) => (!c.ok ? RED : c.grey ? GREY : c.soft ? AMBER : GREEN);

  function el(parent, css, text) {
    const node = document.createElement('div');
    node.style.cssText = `position:absolute;box-sizing:border-box;${css}`;
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  function line(parent, check, extra = '') {
    const node = document.createElement('div');
    node.style.cssText = `color:${color(check)};${extra}`;
    node.textContent = check.text;
    parent.appendChild(node);
  }

  function guides(plane, design, height, k) {
    const { L, R } = design.grid;
    L.forEach((left, i) => {
      el(plane, `left:${left}px;top:-40px;width:${R[i] - left}px;height:${height + 80}px;background:rgba(37,99,235,.05);border-left:${k}px dashed ${BLUE};border-right:${k}px dashed ${BLUE}`);
      el(plane, `left:${left}px;top:-38px;font:600 ${10 * k}px/1 Inter,system-ui;color:${BLUE}`, `${i}`);
    });
    el(plane, `left:0;top:-24px;width:${L[0]}px;font:${10 * k}px/1 Inter,system-ui;color:#1d4ed8;text-align:center`, `margin ${L[0]}`);
  }

  /** The ratio guides (SPEC 3.6) some box edge sits on, drawn as orange lines labelled with their power. */
  function ratioGuides(plane, m, design, height, k) {
    const used = design.grid.guides.filter((g) => m.boxes.some((b) => b.x + b.w === g.right || b.x === g.left));
    used.forEach((g) => {
      const power = dp.helpers.powerName(Math.abs(g.k), design);
      const name = `${g.lane} ${g.k > 0 ? `${power}:1` : `1:${power}`}`;
      [g.right, g.left].forEach((x) => el(plane, `left:${x}px;top:-40px;width:0;height:${height + 80}px;border-left:${k}px dashed ${GUIDE}`));
      el(plane, `left:${g.right}px;top:-26px;font:600 ${10 * k}px/1 Inter,system-ui;color:${GUIDE};white-space:nowrap`, `guide ${name}`);
    });
  }

  /** A box fails when one of its own checks fails or its row's edges (rowEdges) do. */
  function boxLabel(plane, box, design, k) {
    const edgesFail = box.edges !== undefined && !box.edges.ok;
    const fail = edgesFail || box.checks.some((c) => !c.ok);
    const outline = el(plane, `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;border:${2 * k}px solid ${fail ? RED : GREEN}`);
    outline.dataset.dpBox = box.id;
    outline.dataset.dpFail = String(fail);
    const label = el(plane, `left:${box.x}px;top:${box.y}px;max-width:${Math.max(box.w, 150 * k)}px;padding:${2 * k}px ${4 * k}px;background:rgba(255,255,255,.9);font:${10.5 * k}px/1.35 Inter,system-ui;color:#111`);
    const head = document.createElement('div');
    head.style.fontWeight = '600';
    head.textContent = `${box.w}×${box.h} · W/H ${dp.helpers.fmt(box.w / box.h)}`;
    label.appendChild(head);
    const key = box.checks.find((c) => /^(font|target)/.test(c.text));
    if (key) line(label, key);
    const bad = box.checks.filter((c) => !c.ok && c !== key);
    bad.forEach((c) => line(label, c));
    if (edgesFail) line(label, box.edges);
    const soft = box.checks.find((c) => c.soft === true || /≈/.test(c.text));
    if (soft && soft !== key) line(label, soft);
  }

  function dimensions(plane, row, design, k) {
    row.boxes.slice(1).forEach((b, i) => {
      const left = row.boxes[i].x + row.boxes[i].w;
      const ok = b.x - left === design.tier.gutter;
      const mid = row.y + Math.min(row.h / 2, 60);
      el(plane, `left:${left}px;top:${mid}px;width:${b.x - left}px;height:0;border-top:${2 * k}px solid ${ok ? GREEN : RED}`);
      el(plane, `left:${left}px;top:${mid + 3 * k}px;width:${b.x - left}px;text-align:center;font:600 ${10 * k}px/1 Inter,system-ui;color:${ok ? GREEN : RED}`, `${b.x - left}`);
    });
    if (row.gapAbove === undefined) return;
    const top = row.y - row.gapAbove;
    const x = design.grid.lanes.full.left - 14 * k;
    const gapCheck = row.checks.find((c) => /^(gap|top)/.test(c.text));
    const c = gapCheck ? color(gapCheck) : RED;
    el(plane, `left:${x}px;top:${top}px;width:0;height:${row.gapAbove}px;border-left:${2 * k}px solid ${c}`);
    el(plane, `left:${x - 46 * k}px;top:${top + row.gapAbove / 2 - 6 * k}px;width:${44 * k}px;text-align:right;font:600 ${10 * k}px/1 Inter,system-ui;color:${c}`, `${row.gapAbove}`);
  }

  /** The plane over the page content, in page px. */
  function plane(root, m, design) {
    const page = document.querySelector('[data-testid=page]');
    const content = page.querySelector('.lp-content').getBoundingClientRect();
    const height = Math.max(0, ...m.rows.map((r) => r.y + r.h));
    const p = el(root, `left:${page.getBoundingClientRect().left + scrollX}px;top:${content.top + scrollY}px;width:${design.w}px;height:${height}px;transform:scale(${m.scale});transform-origin:0 0`);
    const k = 1 / m.scale;
    guides(p, design, height, k);
    ratioGuides(p, m, design, height, k);
    m.rows.forEach((row) => dimensions(p, row, design, k));
    m.boxes.forEach((box) => boxLabel(p, box, design, k));
    return { left: page.getBoundingClientRect().left + scrollX, right: page.getBoundingClientRect().right + scrollX, top: content.top + scrollY };
  }

  dp.draw = (m, design, info, options = {}) => {
    document.getElementById('dp-overlay')?.remove();
    const root = el(document.body, 'left:0;top:0;width:0;height:0;z-index:2147483000;pointer-events:none');
    root.id = 'dp-overlay';
    const at = plane(root, m, design);
    const legend = dp.legend(root, m, design, info, at, options);
    const notes = options.compact ? legend : dp.rowNotes(root, m, at);
    return Math.ceil(Math.max(legend, notes));
  };

  dp.ui = { el, line, color, GREEN, RED, AMBER, GREY };
})();
