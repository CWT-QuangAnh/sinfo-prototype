import { useMemo, useState, useCallback } from 'react';
import type { MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

/**
 * Coverage bar for the "Mã thiếu Cav" pane. Replaces the per-cavity red-pill wall: one thin
 * segment per cavity position in the drawing's range — measured positions green, missing ones red.
 * The whole bar reads as the proportion + clustering of what wasn't measured at a glance.
 *
 * Each segment's `#n` shows in a custom tooltip on hover. We deliberately avoid the native `title`
 * attribute (browser-delayed ~1s, unstyleable, and the screenshot showed the lag) in favour of an
 * instant `position: fixed` label portalled to <body> so the scroll container can't clip it.
 */
interface CavCoverageBarProps {
  totalCav: number;
  cavRange: string; // e.g. "#37 - #52"
  missingCavs: number[];
}

/** Parse a "#37 - #52" style range into [start, end]; null when it isn't a clean ascending range. */
function parseRange(range: string): [number, number] | null {
  const m = range.match(/(\d+)\D+(\d+)/);
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) return null;
  return [start, end];
}

/**
 * The cavity positions to draw. Prefer the declared range (so measured positions show too); fall
 * back to just the missing list when the range is unparseable or doesn't match the total — degrading
 * to an all-red bar rather than rendering nothing.
 */
function positionsFor(totalCav: number, cavRange: string, missingCavs: number[]): number[] {
  const parsed = parseRange(cavRange);
  if (parsed) {
    const [start, end] = parsed;
    if (end - start + 1 === totalCav) {
      return Array.from({ length: totalCav }, (_, i) => start + i);
    }
  }
  return [...missingCavs].sort((a, b) => a - b);
}

interface Tip {
  x: number;
  y: number;
  text: string;
}

export default function CavCoverageBar({ totalCav, cavRange, missingCavs }: CavCoverageBarProps) {
  const { t } = useTranslation();
  const [tip, setTip] = useState<Tip | null>(null);

  const positions = useMemo(
    () => positionsFor(totalCav, cavRange, missingCavs),
    [totalCav, cavRange, missingCavs],
  );
  const missingSet = useMemo(() => new Set(missingCavs), [missingCavs]);

  // Track hover at the container and read the segment's data-cav — instant, styleable, unclipped.
  const handleMove = useCallback((e: MouseEvent<HTMLDivElement>) => {
    const cav = (e.target as HTMLElement).dataset?.cav;
    if (cav) setTip({ x: e.clientX, y: e.clientY, text: cav });
    else setTip(null);
  }, []);
  const handleLeave = useCallback(() => setTip(null), []);

  const aria = t('iqc.overview.cav.bar_aria', {
    missing: missingCavs.length,
    total: totalCav,
    range: cavRange,
  });

  return (
    <div
      className="cav-cov-track"
      role="img"
      aria-label={aria}
      data-testid="cav-cov-track"
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      {positions.map((n) => (
        <span
          key={n}
          className={missingSet.has(n) ? 'cav-seg miss' : 'cav-seg done'}
          data-cav={`#${n}`}
        />
      ))}
      {tip &&
        createPortal(
          <div className="cav-tip" style={{ left: tip.x, top: tip.y }}>
            {tip.text}
          </div>,
          document.body,
        )}
    </div>
  );
}
