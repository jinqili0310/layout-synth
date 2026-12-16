/*
 * Design proof, part 2 (runs in the editor tab): row checks and the whole-page measurement. A row is the boxes
 * that share a top; it must fill one lane exactly with equal gutters (SPEC 6.4), sit on the baseline grid and be
 * one rowGap or sectionGap below the row above (SPEC 5.1). The page's scale checks (scales.js) count with them.
 */
(() => {
  const dp = (window.__dp = window.__dp || {});
  const { fmt, docBlocks, measureBox, boxChecks, rowsOf, laneOf, step } = dp.helpers;

  function fillCheck(row, lane, design) {
    if (!lane) {
      const a = row.boxes[0].x;
      const last = row.boxes[row.boxes.length - 1];
      return { text: `✗ spans ${a}..${last.x + last.w}, not a lane`, ok: false };
    }
    const widths = row.boxes.map((b) => b.w);
    const gutters = row.boxes.length - 1;
    const sum = widths.reduce((s, x) => s + x, 0) + gutters * design.tier.gutter;
    const laneWidth = lane.right - lane.left;
    const dead = laneWidth - sum;
    const terms = `${widths.join('+')}${gutters ? ` + ${gutters}×${design.tier.gutter}` : ''}`;
    return { text: `${lane.name} lane: ${terms} = ${sum} = ${laneWidth} ${dead === 0 ? '✓ fills width, 0 px dead' : `✗ ${dead} px dead`}`, ok: dead === 0 };
  }

  function gutterChecks(row, design) {
    const gaps = row.boxes.slice(1).map((b, i) => b.x - (row.boxes[i].x + row.boxes[i].w));
    row.gaps = gaps;
    if (!gaps.length) return [];
    const ok = gaps.every((g) => g === design.tier.gutter);
    return [{ text: `gutters ${gaps.join(', ')} ${ok ? `all = ${design.tier.gutter} ✓` : `✗ want ${design.tier.gutter}`}`, ok }];
  }

  function verticalChecks(row, prev, design) {
    // SPEC 3.4: a row opens a section when it starts with a heading, menu bar or footer, or follows a menu bar.
    const opener = (k) => k === 'heading' || k === 'menu' || k === 'footer';
    const heading = opener(row.boxes[0].kind) || (!!prev && prev.boxes.some((b) => b.kind === 'menu'));
    const want = prev ? (heading ? design.tier.sectionGap : design.tier.rowGap) : 0;
    const gap = prev ? row.y - (prev.y + prev.h) : row.y;
    row.gapAbove = gap;
    const sameH = row.boxes.every((b) => b.h === row.h);
    return [
      { text: `${prev ? `gap ${gap} ${heading ? 'sectionGap' : 'rowGap'}` : `top ${gap}`} ${gap === want ? '✓' : `✗ want ${want}`}`, ok: gap === want },
      { text: `H ${row.h} = ${row.h / design.b}×${design.b} baseline ${row.h % design.b === 0 && sameH ? '✓' : '✗'}`, ok: row.h % design.b === 0 && sameH },
    ];
  }

  function headingCheck(row, lane) {
    if (!row.boxes.some((b) => b.kind === 'heading')) return [];
    const ok = row.boxes.length === 1 && lane !== undefined && lane.left === lane.fullLeft && lane.right === lane.fullRight;
    return [{ text: `heading alone in full lane ${ok ? '✓' : '✗'}`, ok }];
  }

  /** Adjacent widths a power of r within 2% (SPEC 6.5 ratio.siblings): a rule at 8+ columns, not governed at 4. */
  function siblingNotes(row, design) {
    return row.boxes.slice(1).map((b, i) => {
      const a = row.boxes[i];
      const { k, ok } = dp.helpers.powerOf(a.w, b.w, design);
      const head = `${a.id}:${b.id} W ${a.w}:${b.w} = ${fmt(Math.max(a.w, b.w) / Math.min(a.w, b.w))}`;
      if (design.tier.columns < 8) return { text: `${head} · not governed at 4 columns`, ok: true, grey: 'phone' };
      return { text: ok ? `${head} = ${dp.helpers.powerName(k, design)} ✓` : `${head} ✗ not r^k ±2%`, ok };
    });
  }

  function rowChecks(row, prev, design) {
    const lane = laneOf(row, design);
    const full = design.grid.lanes.full;
    if (lane) Object.assign(lane, { fullLeft: full.left, fullRight: full.right });
    row.lane = lane ? lane.name : undefined;
    row.edges = dp.helpers.rowEdges(row.boxes, design);
    row.boxes.forEach((b) => { b.edges = row.edges; });
    return [fillCheck(row, lane, design), row.edges, ...gutterChecks(row, design), ...verticalChecks(row, prev, design), ...headingCheck(row, lane), ...siblingNotes(row, design)];
  }

  /** A soft note when a box's W/H is within 2% of the ratio or its inverse ("≈ φ"). */
  function ratioNote(box, design) {
    const q = box.w / box.h;
    const sym = design.symbol;
    if (Math.abs(q - design.ratio) / design.ratio < 0.02) return { text: `W/H ≈ ${sym}`, ok: true, soft: true };
    if (Math.abs(q * design.ratio - 1) < 0.02) return { text: `H/W ≈ ${sym}`, ok: true, soft: true };
    return undefined;
  }

  /** The page measured and checked; `el` references are kept for drawing and dropped by `plain`. */
  dp.measure = (design) => {
    const page = document.querySelector('[data-testid=page]');
    const scale = page.getBoundingClientRect().width / Number(page.dataset.width);
    const frame = { left: page.getBoundingClientRect().left, top: page.querySelector('.lp-content').getBoundingClientRect().top };
    const { title, byId } = docBlocks();
    const boxes = [...page.querySelectorAll('.lp-box')].map((el) => measureBox(el, frame, scale));
    for (const box of boxes) {
      box.checks = boxChecks(box, byId.get(box.id), design);
      const note = ratioNote(box, design);
      if (note) box.checks.push(note);
      if (box.font) box.step = step(box.font, design).k;
    }
    const rows = rowsOf(boxes);
    rows.forEach((row, i) => { row.checks = rowChecks(row, rows[i - 1], design); });
    const scales = dp.scaleChecks(boxes, rows, byId, design);
    const all = [...boxes.flatMap((b) => b.checks), ...rows.flatMap((r) => r.checks), ...Object.values(scales).flat()];
    const complete = boxes.length === byId.size;
    return { title, scale, boxes, rows, scales, complete, blocks: byId.size, passed: all.filter((c) => c.ok).length, failed: all.filter((c) => !c.ok) };
  };

  /** A measurement without DOM references, for the e2e script. */
  dp.plain = (m) => ({
    title: m.title, complete: m.complete, blocks: m.blocks, passed: m.passed, failed: m.failed.map((c) => c.text),
    boxes: m.boxes.map(({ el, ...b }) => ({ ...b, checks: b.checks.map((c) => c.text) })),
    rows: m.rows.map((r) => ({ y: r.y, h: r.h, lane: r.lane, ids: r.boxes.map((b) => b.id), checks: r.checks.map((c) => c.text) })),
  });

  /** A short hash of the measured boxes, so equal drawings have equal hashes. */
  dp.hashBoxes = async () => {
    const page = document.querySelector('[data-testid=page]');
    const scale = page.getBoundingClientRect().width / Number(page.dataset.width);
    const frame = { left: page.getBoundingClientRect().left, top: page.querySelector('.lp-content').getBoundingClientRect().top };
    const text = [...page.querySelectorAll('.lp-box')].map((el) => measureBox(el, frame, scale)).map((b) => `${b.id}:${b.x},${b.y},${b.w},${b.h},${b.font ?? ''}`).join(';');
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(bytes)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
  };
})();
