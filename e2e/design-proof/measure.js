/*
 * Design proof, part 1 (runs in the editor tab): measures the drawn page with getBoundingClientRect and computed
 * style only, and checks every measurement against `design`, the values design-proof/model.cjs recomputed from
 * SPEC 3 and 7. Nothing here reads the solver's output. Each check is { text, ok, soft }: soft checks are cost
 * preferences (COST), shown in amber and never failed.
 */
(() => {
  const dp = (window.__dp = window.__dp || {});
  const SUP = ['⁰', '¹', '²', '³', '⁴'];
  const fmt = (x, d = 3) => Number(x.toFixed(d)).toString();

  /** The open page from localStorage, as the editor saved it: block id → block. */
  function docBlocks() {
    const index = JSON.parse(localStorage.getItem('layout-editor:index') || '{}');
    const doc = JSON.parse(localStorage.getItem(`layout-editor:page:${index.current}`) || '{"blocks":[]}');
    return { title: doc.title, byId: new Map(doc.blocks.map((b) => [b.id, b])) };
  }

  /** The widest drawn width of each `.lp-line` of a text box (a Range measures the glyphs, not the block). */
  function lineWidths(el, scale) {
    return [...el.querySelectorAll('.lp-line')].map((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      return range.getBoundingClientRect().width / scale;
    });
  }

  /** One drawn box in page px: x from the page's left edge, y from the content's top. */
  function measureBox(el, frame, scale) {
    const r = el.getBoundingClientRect();
    const box = {
      el, id: el.dataset.block, kind: el.dataset.kind,
      x: Math.round((r.left - frame.left) / scale), y: Math.round((r.top - frame.top) / scale),
      w: Math.round(r.width / scale), h: Math.round(r.height / scale),
    };
    const typed = el.querySelector('.lp-text') || (el.classList.contains('lp-composite') ? el : undefined);
    if (typed) {
      const cs = getComputedStyle(typed);
      box.font = parseFloat(cs.fontSize);
      box.lineHeight = parseFloat(cs.lineHeight);
    }
    if (el.querySelector('.lp-text')) {
      box.lines = lineWidths(el, scale);
    }
    if (el.classList.contains('lp-composite')) {
      const bottoms = [...el.children].map((c) => c.getBoundingClientRect());
      box.partsBottom = Math.max(0, ...bottoms.map((c) => Math.round((c.bottom - r.top) / scale)));
      box.partsRight = Math.max(0, ...bottoms.map((c) => Math.round((c.right - r.left) / scale)));
    }
    return box;
  }

  /** The type-scale step of a font size, written as 16·r^k. */
  function step(size, design) {
    const k = design.typeScale.indexOf(size);
    if (k < 0) return { k, text: `${size}px ∉ type scale` };
    const base = design.key === 'golden' ? 'φ' : fmt(design.ratio);
    return { k, text: k === 0 ? `${size} = 16` : `${size} = 16·${design.key === 'golden' ? base : `${base}`}${SUP[k]}` };
  }

  function expectedFont(box, block, design) {
    if (box.kind === 'heading') return { size: design.tier.headingSizes[block.level - 1], lh: design.tier.headingLineHeights[block.level - 1] };
    return { size: design.tier.textSize, lh: design.tier.textLineHeight };
  }

  /** Checks of a text, heading or composite box: snapped font size, line height, clipping and slack. */
  function typeChecks(box, block, design) {
    const out = [];
    const want = expectedFont(box, block, design);
    const s = step(box.font, design);
    out.push({ text: `font ${s.text}${box.font === want.size ? ' ✓' : ` ✗ want ${want.size}`}`, ok: box.font === want.size });
    out.push({ text: `line ${box.lineHeight}${box.lineHeight === want.lh ? ' ✓' : ` ✗ want ${want.lh}`}`, ok: box.lineHeight === want.lh });
    if (box.lines) {
      const used = box.lines.length * box.lineHeight;
      const slack = box.h - used;
      out.push({ text: `${box.lines.length}×${box.lineHeight}=${used} ≤ H, slack ${slack} ≤ ${box.lineHeight}`, ok: slack >= 0 && slack <= box.lineHeight });
      const widest = Math.max(0, ...box.lines);
      out.push({ text: `widest line ${fmt(widest, 1)} ≤ W`, ok: widest <= box.w });
    } else {
      out.push({ text: `parts end ${box.partsBottom} ≤ H, ${box.partsRight} ≤ W`, ok: box.partsBottom <= box.h && box.partsRight <= box.w });
    }
    return out;
  }

  /** Checks of an image box: crop tolerance around the picture's aspect (SPEC 6.5 clip.crop) and the cap (SPEC 7). */
  function imageChecks(box, block, design) {
    const [an, ad] = block.aspect;
    const t = block.cropTolerance ?? 15;
    const lo = (an / ad) * (1 - t / 100);
    const hi = (an / ad) * (1 + t / 100);
    const ok = (100 - t) * an * box.h <= 100 * ad * box.w && 100 * ad * box.w <= (100 + t) * an * box.h;
    return [
      { text: `target ${an}:${ad}=${fmt(an / ad)} ±${t}% → [${fmt(lo)}, ${fmt(hi)}]${ok ? ' ✓' : ' ✗'}`, ok },
      { text: `H ${box.h} ≤ cap ${design.imageCap}${box.h <= design.imageCap ? ' ✓' : ' ✗'}`, ok: box.h <= design.imageCap },
    ];
  }

  function widthChecks(box, block) {
    const out = [];
    if (block.minWidth !== undefined) out.push({ text: `W ≥ min ${block.minWidth}`, ok: box.w >= block.minWidth });
    if (block.maxWidth !== undefined) out.push({ text: `W ≤ max ${block.maxWidth}`, ok: box.w <= block.maxWidth });
    return out;
  }

  /** Every check of one box; its edges are checked with its row (rowEdges). */
  function boxChecks(box, block, design) {
    const checks = [];
    if (!block) return [...checks, { text: 'block missing from the saved page', ok: false }];
    if (box.kind === 'image') checks.push(...imageChecks(box, block, design));
    else checks.push(...typeChecks(box, block, design));
    return [...checks, ...widthChecks(box, block)];
  }

  /** Groups boxes into rows (same top and height), top to bottom. */
  function rowsOf(boxes) {
    const rows = [];
    for (const box of [...boxes].sort((a, b) => a.y - b.y || a.x - b.x)) {
      const row = rows.find((r) => r.y === box.y);
      if (row) row.boxes.push(box);
      else rows.push({ y: box.y, h: box.h, boxes: [box] });
    }
    return rows;
  }

  /** The lane a row covers, by its outer edges. */
  function laneOf(row, design) {
    const left = row.boxes[0].x;
    const last = row.boxes[row.boxes.length - 1];
    const found = Object.entries(design.grid.lanes).filter(([, l]) => l.left === left && l.right === last.x + last.w);
    return found.length ? { name: found.map(([n]) => n).join(' = '), ...found[0][1] } : undefined;
  }

  /** SPEC 6.5: the k in 0..4 with 50·|P0·hi − Pk·lo| ≤ Pk·lo, if any (P from presets, recomputed in model.cjs). */
  function powerOf(a, b, design) {
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    const powers = [1e6, ...design.powers];
    const k = powers.findIndex((p) => 50 * Math.abs(1e6 * hi - p * lo) <= p * lo);
    return { k, ok: k >= 0 };
  }

  function powerName(k, design) {
    const s = /[:/]/.test(design.symbol) ? `(${design.symbol})` : design.symbol;
    return k === 0 ? '1:1' : `${s}${SUP[k] || ''}`;
  }

  /** SPEC 3.6: a two-box row on one lane at 8+ columns whose inner edges are that lane's guide for its measured k. */
  function ratioEdges(boxes, design) {
    if (design.tier.columns < 8 || boxes.length !== 2) return undefined;
    const [a, b] = boxes;
    const lanes = Object.entries(design.grid.lanes).filter(([, l]) => l.left === a.x && l.right === b.x + b.w).map(([n]) => n);
    const { k } = powerOf(a.w, b.w, design);
    const signed = a.w > b.w ? k : -k;
    const guide = design.grid.guides.find((g) => lanes.includes(g.lane) && g.k === signed);
    if (!guide || guide.right !== a.x + a.w || guide.left !== b.x) return undefined;
    return { text: `edges: ${guide.lane} lane, ${signed > 0 ? '' : '1/'}${powerName(k, design)} guide ${guide.right} | ${guide.left} ✓`, ok: true };
  }

  /**
   * SPEC 3.3, 3.6: a row's edges against its own expected edges only. A column row has every left on a column's L
   * and every right on a column's R; a ratio row has its lane's outer edges and the guide of that lane and k inside.
   */
  function rowEdges(boxes, design) {
    const { L, R } = design.grid;
    const spans = boxes.map((b) => [b.x, b.x + b.w]);
    if (spans.every(([l, r]) => L.includes(l) && R.includes(r))) return { text: 'edges on columns L | R ✓', ok: true };
    const ratio = ratioEdges(boxes, design);
    if (ratio) return ratio;
    return { text: `✗ edges ${spans.map(([l, r]) => `${l}..${r}`).join(', ')} not on columns or this row's lane guide`, ok: false };
  }

  /**
   * SPEC 3.2, 3.3: the measured outer edges of the drawn boxes against the widest lane the rows fill (the model's
   * L and R; space beside a narrower lane is margin). With a full-lane row that is x₀ and w − x₀ − C, exactly.
   */
  function margins(rows, design) {
    const boxes = rows.flat();
    const left = Math.min(...boxes.map((b) => b.x));
    const right = design.w - Math.max(...boxes.map((b) => b.x + b.w));
    const used = rows.map((r) => laneOf({ boxes: r }, design)).filter(Boolean);
    if (!used.length) return { text: `✗ margins ${left} | ${right} measured: no row fills a lane`, ok: false };
    const lane = used.reduce((p, q) => (q.right - q.left > p.right - p.left ? q : p));
    const want = [lane.left, design.w - lane.right];
    const ok = left === want[0] && right === want[1];
    const basis = lane.left === design.grid.x0 ? `x₀ = ${want[0]}, w − x₀ − C = ${want[1]}` : `widest lane used (${lane.name}) ${want[0]} | ${want[1]}`;
    return { text: `margins ${left} | ${right} measured; ${basis} ${ok ? '✓' : '✗'}`, ok };
  }

  dp.helpers = { fmt, docBlocks, measureBox, boxChecks, rowsOf, laneOf, step, powerOf, powerName, rowEdges, margins };
})();
