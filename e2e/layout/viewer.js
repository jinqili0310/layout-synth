/* Layout viewer for the e2e scripts. window.layoutViewer.show(scene) draws scene.layout (format layout/2) at
 * scene.width with the frame formulas of docs/layout/SPEC.md sections 3 and 5.1 and returns what it drew. */
(function () {
  'use strict';
  let presets = null;
  const ready = fetch('../../docs/layout/data/presets.json').then((r) => r.json()).then((d) => { presets = d.presets; })
    .then(() => document.fonts.load('16px "Inter Layout"'));

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const presetKey = (page) => (page && page.heuristic && page.heuristic.kind === 'modular' ? page.heuristic.ratio : 'golden');
  const heightAt = (steps, w) => steps.reduce((h, [from, value]) => (from <= w ? value : h), steps[0] ? steps[0][1] : 0);

  function columns(frame, w, cmax) {
    const c = Math.min(w - 2 * frame.margin, cmax);
    const x0 = Math.floor((w - c) / 2);
    const a = c - (frame.columns - 1) * frame.gutter;
    const left = (i) => x0 + i * frame.gutter + Math.floor((i * a) / frame.columns);
    const right = (i) => x0 + i * frame.gutter + Math.floor(((i + 1) * a) / frame.columns);
    return { x0, c, left, right, n: frame.columns };
  }

  /** x and width of each box (SPEC 5.1); a ratio row's two boxes meet at the lane's guide for r^|split| (SPEC 3.6). */
  function spots(row, grid, frame, preset, w) {
    const tier = preset && preset.tiers.find((t) => t.minWidth <= w && w <= t.maxWidth);
    if (row.split === undefined || row.boxes.length !== 2 || !tier) {
      return row.boxes.map((box) => ({ x: grid.left(box.col), width: grid.right(box.col + box.span - 1) - grid.left(box.col) }));
    }
    const [first, last] = tier.lanes[row.lane];
    const usable = grid.right(last) - grid.left(first) - frame.gutter;
    const q = 1000000 + preset.ratioPowers[Math.abs(row.split) - 1];
    const narrow = Math.floor((2 * usable * 1000000 + q) / (2 * q));
    const w0 = row.split > 0 ? usable - narrow : narrow;
    return [{ x: grid.left(first), width: w0 }, { x: grid.left(first) + w0 + frame.gutter, width: usable - w0 }];
  }

  /** layout/2 (SPEC 5): the frame entry covering w, and the row instances covering w in array order. */
  function rowsAt(layout, w) {
    const entry = (layout.frames || []).find((f) => f.from <= w && w <= f.to);
    if (!entry) return { problem: `no frame covers ${w} px` };
    if (!Array.isArray(layout.rows)) return { problem: 'the layout has no rows' };
    const rows = layout.rows.filter((r) => r.from <= w && w <= r.to && Array.isArray(r.boxes) && r.boxes.length > 0);
    return { frame: entry.frame, rows: rows.map((r) => ({ lane: r.lane, split: r.split, height: heightAt(r.height, w), boxes: r.boxes })) };
  }

  function place(scene) {
    const w = scene.width;
    const at = rowsAt(scene.layout, w);
    if (at.problem) return at;
    const preset = presets[presetKey(scene.page)];
    const grid = columns(at.frame, w, preset ? preset.maxContentWidth : Infinity);
    const kinds = new Map((scene.page.blocks || []).map((b) => [b.id, b]));
    let y = 0;
    const boxes = [];
    at.rows.forEach((row, r) => {
      const first = kinds.get(row.boxes[0] && row.boxes[0].block);
      if (r > 0) y += first && first.kind === 'heading' ? at.frame.sectionGap : at.frame.rowGap;
      spots(row, grid, at.frame, preset, w).forEach(({ x, width }, i) => {
        boxes.push({ block: row.boxes[i].block, fontSize: row.boxes[i].fontSize, x, y, width, height: row.height });
      });
      y += row.height;
    });
    return { frame: at.frame, grid, boxes, height: y, rows: at.rows.length };
  }

  function lineHeight(block, w, key) {
    const tier = (presets[key] || presets.golden).tiers.find((t) => t.minWidth <= w && w <= t.maxWidth);
    if (!tier) return 24;
    return block.kind === 'heading' ? tier.headingLineHeights[block.level - 1] : tier.textLineHeight;
  }

  function hue(id) {
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return h;
  }

  function drawBox(box, block, scene, hit) {
    const kind = block ? block.kind : 'unknown';
    const tone = hit && scene.highlightTone === 'edit' ? ' hit edit' : ' hit';
    const node = el('div', `box ${kind}${hit ? tone : ''}`);
    Object.assign(node.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` });
    node.dataset.block = box.block;
    if (kind === 'text' || kind === 'heading') {
      const text = el('div', 'text');
      Object.assign(text.style, { fontSize: `${box.fontSize}px`, lineHeight: `${lineHeight(block, scene.width, presetKey(scene.page))}px` });
      block.text.split(' ').forEach((word, i) => {
        if (i > 0) text.append(' ');
        text.append(el('span', 'w', word));
      });
      node.append(text);
    } else if (kind === 'image') {
      const h = hue(box.block);
      node.style.background = `linear-gradient(160deg, hsl(${h} 70% 82%), hsl(${(h + 40) % 360} 55% 52%))`;
    }
    const tag = hit ? `${hit} · ${box.block}` : kind === 'image' ? `${box.block} ${block.aspect.join(':')}` : box.block;
    node.append(el('span', 'label', tag));
    return node;
  }

  function header(scene, placed) {
    const head = el('div', 'head');
    head.append(el('div', 'title', scene.title || ''));
    const tier = placed.frame ? `${placed.frame.columns} columns · ` : '';
    const rows = placed.rows !== undefined ? ` · ${placed.rows} rows · ${placed.height} px tall` : '';
    head.append(el('div', 'meta', `${scene.width} px · ${tier}${presetKey(scene.page)}${rows}${scene.note ? ` · ${scene.note}` : ''}`));
    const report = scene.report;
    if (report) {
      const okText = scene.okText || 'verifier: ok, no violations at any width from 320 to 2560 px';
      const lines = report.ok ? [okText]
        : report.violations.slice(0, 4).map((v) => `${v.code}  ${v.block || '-'}  ${v.from}-${v.to}  ${v.details}`);
      head.append(el('div', `verdict ${report.ok ? 'ok' : 'bad'}`, lines.join('\n')));
    }
    return head;
  }

  function stage(scene, placed) {
    const node = el('div', 'stage');
    const height = Math.max(placed.height || 0, 120);
    Object.assign(node.style, { width: `${scene.width}px`, height: `${height}px` });
    if (placed.problem) {
      node.append(el('div', 'note', `nothing to draw: ${placed.problem}`));
      return { node, height };
    }
    const content = el('div', 'content');
    Object.assign(content.style, { left: `${placed.grid.x0}px`, width: `${placed.grid.c}px` });
    node.append(content);
    for (let i = 0; i < placed.grid.n; i++) {
      const col = el('div', 'col');
      Object.assign(col.style, { left: `${placed.grid.left(i)}px`, width: `${placed.grid.right(i) - placed.grid.left(i)}px` });
      node.append(col);
    }
    const blocks = new Map((scene.page.blocks || []).map((b) => [b.id, b]));
    const hits = new Map((scene.highlights || []).filter((h) => h.block).map((h) => [h.block, h.code]));
    for (const box of placed.boxes) node.append(drawBox(box, blocks.get(box.block), scene, hits.get(box.block)));
    return { node, height };
  }

  /** Draws the scene; returns the boxes in page pixels and whether every highlighted block was drawn. */
  function show(scene) {
    const shot = document.getElementById('shot');
    shot.replaceChildren();
    const placed = place(scene);
    shot.append(header(scene, placed));
    const drawn = new Set((placed.boxes || []).map((b) => b.block));
    const missing = (scene.highlights || []).filter((h) => h.block && !drawn.has(h.block));
    if (missing.length > 0) {
      const names = missing.map((h) => `${h.block} (${h.code})`).join(', ');
      shot.append(el('div', 'verdict bad', `not drawn at ${scene.width} px, no row holds it: ${names}`));
    }
    const { node, height } = stage(scene, placed);
    const scale = Math.min(1, (scene.maxPx || 960) / scene.width);
    const clip = el('div', 'clip');
    const shown = Math.min(height * scale, scene.maxHeight || 900);
    Object.assign(clip.style, { width: `${Math.ceil(scene.width * scale)}px`, height: `${Math.ceil(shown)}px` });
    const hitBlocks = new Set((scene.highlights || []).map((h) => h.block));
    const target = (placed.boxes || []).find((b) => hitBlocks.has(b.block));
    const offset = target ? Math.max(0, Math.min(target.y * scale - 40, height * scale - shown)) : 0;
    node.style.transform = `translateY(${-offset}px) scale(${scale})`;
    if (offset > 0) clip.append(el('div', 'above', `${Math.round(offset / scale)} px above not shown`));
    if (offset + shown < height * scale - 0.5) {
      clip.classList.add('cut');
      clip.dataset.cut = `${Math.round(height - (offset + shown) / scale)} px more below`;
    }
    clip.append(node);
    shot.append(clip);
    return {
      problem: placed.problem || null,
      boxes: placed.boxes || [],
      height: placed.height || 0,
      scale,
      missingHighlights: missing.map((h) => h.block),
    };
  }

  window.layoutViewer = { ready, show };
}());
