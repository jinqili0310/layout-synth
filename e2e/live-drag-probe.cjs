/**
 * Frame timing for e2e/builder-07-live-drag.cjs: installs a probe in the editor tab that records, while a drag is
 * held, the time from each target change (the move layer's target, the resize snap, the gap step, the add spot) to
 * the re-flowed frame on screen (the live-frame element's key), the gaps between animation frames, and long tasks.
 * The editor's own counts are on window.__liveDrag (apps/editor/src/ui/useLiveDrag.ts).
 */

/** Starts recording in the page; `stopProbe` returns the numbers. */
async function startProbe(page) {
  await page.evaluate(() => {
    const p = { on: true, gaps: [], long: [], reflow: [], cue: undefined, key: '' };
    window.__probe = p;
    const live = window.__liveDrag;
    p.from = live ? { work: live.stats.work.length, trips: live.stats.trips.length, renders: live.renders.length } : { work: 0, trips: 0, renders: 0 };
    let last = performance.now();
    const loop = (t) => {
      p.gaps.push(t - last);
      last = t;
      if (p.on) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    p.observer = new PerformanceObserver((list) => list.getEntries().forEach((e) => p.long.push(e.duration)));
    try { p.observer.observe({ type: 'longtask' }); } catch { /* not supported */ }
    const cue = (el) => [el.dataset.target, el.dataset.verdict, el.dataset.twelfths, el.dataset.value, el.dataset.where].join('|');
    p.mutations = new MutationObserver((records) => {
      const now = performance.now();
      // Cues first: a cue and the frame it asked for can land in one batch.
      const order = [...records].sort((a, b) => Number(a.target.dataset.testid === 'live-frame') - Number(b.target.dataset.testid === 'live-frame'));
      for (const r of order) {
        const el = r.target;
        const id = el.dataset.testid;
        if (id === 'live-frame') {
          if (el.dataset.key && el.dataset.key !== p.key && p.cue !== undefined) {
            p.reflow.push(now - p.cue);
            p.cue = undefined;
          }
          p.key = el.dataset.key ?? '';
        } else if (id === 'move-layer' || id === 'snap-line' || (id === 'gap-chip' && el.classList.contains('focus'))) {
          const c = cue(el);
          // Timed from the latest change that asks for a new page; a blocked spot keeps the page as it is.
          if (c !== el.__cue) {
            el.__cue = c;
            p.cue = el.dataset.verdict === 'blocked' || (id === 'move-layer' && !el.dataset.target) ? undefined : now;
          }
        }
      }
    });
    p.mutations.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-target', 'data-verdict', 'data-twelfths', 'data-value', 'data-key', 'data-where'] });
  });
}

const sorted = (xs) => [...xs].sort((a, b) => a - b);
const pick = (xs, q) => (xs.length ? sorted(xs)[Math.min(xs.length - 1, Math.floor(q * xs.length))] : NaN);
const round = (x) => Math.round(x * 10) / 10;
const summary = (xs) => ({ n: xs.length, median: round(pick(xs, 0.5)), p95: round(pick(xs, 0.95)), max: xs.length ? round(Math.max(...xs)) : NaN });

async function stopProbe(page) {
  const raw = await page.evaluate(() => {
    const p = window.__probe;
    p.on = false;
    p.observer.disconnect();
    p.mutations.disconnect();
    const live = window.__liveDrag;
    return {
      gaps: p.gaps.slice(1), long: p.long, reflow: p.reflow,
      work: live ? live.stats.work.slice(p.from.work) : [],
      trips: live ? live.stats.trips.slice(p.from.trips) : [],
      renders: live ? live.renders.slice(p.from.renders) : [],
    };
  });
  const perFrame = raw.renders.map((r, i) => r + (raw.work[i] ?? 0));
  return {
    reflowEach: raw.reflow.map(round),
    reflow: summary(raw.reflow), trip: summary(raw.trips), mainPerFrame: summary(perFrame), render: summary(raw.renders),
    send: summary(raw.work), frameGap: summary(raw.gaps), longTasks: raw.long.length, longestTask: round(Math.max(0, ...raw.long)),
  };
}

const reflowText = (r) => (r.n ? `median ${r.median} / p95 ${r.p95} ms (n ${r.n})` : 'none timed (the frame came with its cue)');
const describe = (t) => `target→frame ${reflowText(t.reflow)}; solve round trip median ${t.trip.median} ms;`
  + ` main thread per frame median ${t.mainPerFrame.median} / p95 ${t.mainPerFrame.p95} / max ${t.mainPerFrame.max} ms;`
  + ` frame gap p95 ${t.frameGap.p95} ms; long tasks ${t.longTasks} (longest ${t.longestTask} ms)`;

module.exports = { startProbe, stopProbe, describe };
