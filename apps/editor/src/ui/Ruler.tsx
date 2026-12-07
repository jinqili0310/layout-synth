/**
 * The width ruler: a slider over the widths 320..2560 with a tick at every width where the page's layout changes
 * (breakpoints.ts). Tall ticks are tier changes, short ones are rows that change arrangement.
 */
import { useEffect, useRef, useState } from 'react';
import { rulerTicks, type Breakpoints } from '../model/breakpoints';
import { MAX_WIDTH, MIN_WIDTH } from '../model/limits';

export interface RulerProps {
  width: number;
  points: Breakpoints | undefined;
  disabled: boolean;
  onWidth(width: number): void;
}

/** The slider's thumb is 14 px wide, so its centre runs from 7 px to length - 7 px. */
const THUMB = 14;

function useLength() {
  const ref = useRef<HTMLDivElement>(null);
  const [length, setLength] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => setLength(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, length };
}

export function Ruler({ width, points, disabled, onWidth }: RulerProps) {
  const { ref, length } = useLength();
  const track = Math.max(0, length - THUMB);
  const ticks = points && track > 0 ? rulerTicks(points, MIN_WIDTH, MAX_WIDTH, track) : [];
  return (
    <div className="ruler" ref={ref}>
      <div className="ruler-ticks" data-testid="ruler-ticks" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t.x} className={t.major ? 'tick major' : 'tick'} data-width={t.width} style={{ left: t.x + THUMB / 2 }} title={`${t.width} px`} />
        ))}
      </div>
      <input
        type="range"
        className="ruler-input"
        aria-label="Width slider"
        data-testid="width-slider"
        min={MIN_WIDTH}
        max={MAX_WIDTH}
        value={width}
        disabled={disabled}
        onChange={(e) => onWidth(Number(e.target.value))}
      />
    </div>
  );
}
