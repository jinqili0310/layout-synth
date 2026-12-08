/*
 * Design proof, part 7 (runs in the editor tab): the relationships of one selected block. The page is dimmed but
 * for the block; its siblings (orange), parents (d2 row, d1 section, d0 page) and children (d4 parts) are
 * outlined and joined to it by dashed lines, each labelled with the measured ratio between the two.
 */
(() => {
  const dp = (window.__dp = window.__dp || {});
  const { start, plane, frame, tag, chip, svg, link, centre, card, legendSections, colourNesting, DEPTH, SIB } = dp.relDraw;

  function parentsOf(rel, f) {
    const row = rel.rows[f.row];
    const sec = rel.sections.find((s) => s.rows.includes(row.index));
    return { row, sec, secRect: { x: rel.page.x + 4, y: sec.y - 8, w: rel.page.w - 8, h: sec.h + 16 } };
  }

  /**
   * The block, its siblings and the lines between them; each pair's label sits below the row, under the sibling,
   * so it never covers either box. Returns the pairs and the lowest label's bottom.
   */
  function siblings(p, s, rel, f, row, k) {
    const pairs = rel.siblings.filter((x) => x.a === f.id || x.b === f.id);
    let bottom = row.y + row.h;
    pairs.forEach((pair) => {
      const other = rel.boxes.find((b) => b.id === (pair.a === f.id ? pair.b : pair.a));
      frame(p, other, 3, k, `border-color:${SIB}`);
      tag(p, other.x, other.y + other.h, `sibling ${other.id} · ${other.kind}`, SIB, k);
      const [a, b] = [centre(f), centre(other)];
      link(s, a, b, SIB, k);
      const y = row.y + row.h + 28 * k;
      const label = chip(p, other.x, y, `${pair.a} : ${pair.b}`, pair.checks, k, 'top-left');
      label.style.borderColor = SIB;
      link(s, [(a[0] + b[0]) / 2, a[1]], [other.x + 12 * k, y], SIB, k);
      bottom = Math.max(bottom, y + label.getBoundingClientRect().height * k);
    });
    return { pairs, bottom };
  }

  /** Lines from the block up to its row, section and page, each labelled with the child's share of the parent. */
  function parents(p, s, rel, f, design, k) {
    const { row, sec, secRect } = parentsOf(rel, f);
    frame(p, rel.page, 0, k);
    frame(p, secRect, 1, k);
    frame(p, row, 2, k);
    tag(p, row.x + row.w, row.y, `d2 row ${row.index}`, DEPTH[2], k).style.transform = 'translateX(-100%)';
    tag(p, secRect.x, secRect.y, `d1 section ${sec.index}`, DEPTH[1], k);
    tag(p, rel.page.x, 0, 'd0 page', DEPTH[0], k);
    const links = [
      { colour: DEPTH[0], checks: [sec.checks[0], ...rel.page.checks], title: `d1 section ${sec.index} → d0 page` },
      { colour: DEPTH[1], checks: row.checks.slice(0, 2), title: `d2 row ${row.index} → d1 section ${sec.index}` },
      { colour: DEPTH[2], checks: f.checks, title: `d3 ${f.id} → d2 row ${row.index}` },
    ];
    const from = [f.x + f.w / 2, f.y];
    const left = design.grid.x0;
    const step = design.grid.contentWidth / 3;
    links.forEach((l, i) => {
      const node = chip(p, left + i * step, 0, l.title, l.checks, k, 'top-left');
      const h = node.getBoundingClientRect().height * k;
      const w = node.getBoundingClientRect().width * k;
      const y = Math.min(f.y, secRect.y) - h - 40 * k;
      node.style.top = `${y}px`;
      node.style.borderColor = l.colour;
      node.style.borderWidth = `${2 * k}px`;
      link(s, from, [left + i * step + w / 2, y + h], l.colour, k);
    });
    return { row, sec };
  }

  /** The block's parts (d4), each joined to a label below the row with its share of the block. */
  function childrenOf(p, s, rel, f, top, k) {
    if (!f.children) return top;
    let y = top + 28 * k;
    f.children.groups.forEach((g) => {
      const r = { x: f.x + g.x, y: f.y + g.y, w: g.w, h: g.h };
      frame(p, r, 4, k);
      const label = chip(p, f.x, y, `d4 part ${g.role}${g.n > 1 ? ` ×${g.n}` : ''}`, g.checks, k, 'top-left');
      link(s, [r.x + r.w / 2, r.y + r.h], [f.x + 12 * k, y], DEPTH[4], k);
      y += label.getBoundingClientRect().height * k + 6 * k;
    });
    return y;
  }

  function across(rel, row) {
    const next = rel.rows[row.index + 1];
    const own = row.checks.slice(2);
    const after = next ? next.checks.slice(2).map((c) => ({ ...c, text: `next row: ${c.text}` })) : [];
    return [...own, ...after];
  }

  dp.drawRelFocus = (m, rel, design, info, id) => {
    const root = start();
    const f = rel.boxes.find((b) => b.id === id);
    const { p, at, k } = plane(root, m, design, rel.page.h);
    frame(p, f, 3, k, `box-shadow:0 0 0 99999px rgba(255,255,255,.66)`);
    const s = svg(p, design.w, rel.page.h);
    const { row, sec } = parents(p, s, rel, f, design, k);
    const { pairs, bottom } = siblings(p, s, rel, f, row, k);
    const lowest = childrenOf(p, s, rel, f, bottom, k);
    frame(p, f, 3, k);
    tag(p, f.x, f.y - 16 * k, `d3 block ${f.id} · ${f.kind} · ${f.w}×${f.h}`, DEPTH[3], k);
    const top = at.top + (Math.min(f.y, sec.y) - 220) * m.scale;
    const legend = card(root, at.left - 360, top, 340, `${info.heuristic} · ${design.w} px · block ${f.id}`, legendSections(rel, info));
    const side = card(root, at.right + 20, top, 440, `Relationships of ${f.id} (${f.kind}), measured`, [
      ['Siblings (same row)', pairs.length ? pairs.flatMap((x) => x.checks) : [{ text: 'none: alone in its row', ok: true }], SIB],
      [`d3 → d2 row ${row.index}`, f.checks, DEPTH[2]],
      [`d2 → d1 section ${sec.index}`, row.checks.slice(0, 2), DEPTH[1]],
      ['d1 → d0 page', [...sec.checks, ...rel.page.checks], DEPTH[0]],
      ['d4 parts → d3 block', f.children ? [...f.children.checks, ...f.children.groups.flatMap((g) => g.checks.map((c) => ({ ...c, text: `${g.role}: ${c.text}` })))] : [{ text: 'an image has no parts', ok: true }], DEPTH[4]],
      ['Across rows', across(rel, row), '#111'],
      ['Hierarchy', rel.hierarchy.checks.length ? rel.hierarchy.checks : [{ text: 'one level only', ok: true }], '#111'],
    ]);
    colourNesting(root);
    return { top: Math.floor(top - 8), bottom: Math.ceil(Math.max(legend, side, at.top + (lowest + 20) * m.scale, at.top + (sec.y + sec.h + 20) * m.scale)) };
  };
})();
