import { useEffect, useRef, useState } from 'react';

import { formatLimit, LIMIT_LABEL_STYLE } from './limitLabel';
import { nominalIsDistinct } from './lotCardMapper';
import { lotStats } from './lotStats';

interface Props {
  values: number[];
  // lsl/usl null/absent → no tolerance window: bars aren't spec-coloured and no LSL/USL lines drawn.
  // `nominal` is optional WITHIN a window — see BandSparkline for why one-sided specs have none.
  nominal?: number | null;
  lsl?: number | null;
  usl?: number | null;
  width?: number;
  height?: number;
}

/** √n bins over the DATA range, clamped — the same rule as the SPC-detail histogram. */
function sqrtBins(n: number): number {
  return Math.min(20, Math.max(5, Math.round(Math.sqrt(n))));
}

/** Gap between adjacent columns, in px (same intent as the SPC-detail histogram). */
const BAR_GAP_PX = 2;

/**
 * Smallest centre-to-centre spacing a column may get, in screen px, before the √n bin count is reduced.
 *
 * The bins frame the DATA range but are drawn on the TOLERANCE axis, so a tight lot packs all its bins
 * into a sliver of the panel: a lot holding 7% of its tolerance window across 5 bins gave 2px columns,
 * unreadable on the line-side TV. Widening the columns instead would break their proportion to the
 * tolerance window — and that proportion is the tile's whole message (a narrow, centred cluster = a
 * stable lot), so the bin COUNT gives way rather than the scale.
 */
const MIN_BAR_PITCH_PX = 6;

/**
 * The card's width in SCREEN pixels — i.e. AFTER the wall stage's `scale()` transform.
 *
 * The histogram's viewBox is sized from this so one user unit is exactly one screen pixel, which lets the
 * columns below round to whole pixels and come out all the same width. With a fixed viewBox they could
 * not: every column has the same width in user units, but at the stage's fractional scale their edges
 * land on different sub-pixel phases, so the rasteriser rendered otherwise-identical 3.4px bars as 3px
 * or 4px depending on where they sat — a visible 30% width difference on a card only a few bars wide.
 *
 * getBoundingClientRect (not ResizeObserver's contentRect) because only the former includes the ancestor
 * transform; and the stage's scale changes on window resize WITHOUT changing our layout box, so the
 * window listener is not redundant with the observer.
 */
function useScreenWidth(ref: React.RefObject<HTMLElement>, fallback: number): number {
  const [screenWidth, setScreenWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setScreenWidth(Math.round(el.getBoundingClientRect().width));
    measure();
    window.addEventListener('resize', measure);
    // Absent under jsdom, which has no layout anyway — the fallback width covers that case.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [ref]);
  return screenWidth || fallback;
}

/** Normal-fit curve: chrome, like the nominal line — a neutral tone so it never reads as an OK/NG verdict. */
const FIT_CURVE_LINE = 'rgb(226,232,240)';
/** Enough to stay smooth across the card's width without bloating the path on a wall of tiles. */
const FIT_CURVE_SAMPLES = 48;

/** Width of the single column drawn when every value is identical (or there is only one). Such a bin
 *  has zero data range, so its natural width is 0 and it collapsed to a 0.5-wide invisible hairline —
 *  the card looked empty for a lot that did measure. Wide enough to read across the line-side TV. */
const DEGENERATE_BAR_W = 4;

/**
 * Companion to BandSparkline: the lot card's value DISTRIBUTION as a column histogram.
 *
 * Same logic as the SPC-detail histogram: bins frame the DATA range ([min,max] of the values) so a tight
 * process resolves into a real shape instead of collapsing across the spec window, and the drawing extent
 * is widened to include LSL/USL/nominal so those show as reference lines even when the measurements sit
 * centred. Bars whose centre falls outside [LSL, USL] are red. Without a spec the extent fits the data.
 *
 * Card-specific: columns are drawn contiguously (carved from their own bin with a small gap) so
 * adjacent bars never overlap. The √n bin count is IDENTICAL to the SPC-detail histogram — no
 * pixel-count cap — so a tight, capable process shows its real multi-bar shape here too instead of
 * collapsing to one column when the data band is narrow within the spec window.
 */
export default function BandHistogram({ values, nominal, lsl, usl, width: fallbackWidth = 90, height = 40 }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  // Measured screen width, so the columns can be laid out on whole pixels — see useScreenWidth.
  const width = useScreenWidth(hostRef, fallbackWidth);
  // Gated on the band EDGES only — see BandSparkline for why nominal is not part of this.
  const hasSpec = lsl != null && usl != null;
  const n = values.length;
  const dataLo = n ? Math.min(...values) : 0;
  const dataHi = n ? Math.max(...values) : 1;

  // Extend the drawing extent to include the spec limits (and nominal when there is one) so they always
  // render at the edges, while the bins below stay framed on the data (mirrors the SPC detail's axis vs
  // bin separation).
  const specMarks = hasSpec ? (nominal != null ? [lsl!, usl!, nominal] : [lsl!, usl!]) : [];
  const lo = Math.min(dataLo, ...specMarks);
  const hi = Math.max(dataHi, ...specMarks);
  const pad = (hi - lo) * 0.04 || Math.abs(hi) * 0.01 || 1;
  const min = lo - pad;
  const max = hi + pad;
  const range = max - min || 1;
  const x = (v: number) => ((v - min) / range) * width;

  // Bins frame the data range with the SAME √n rule (and count) as the SPC-detail histogram — no
  // pixel-count cap — so a tight, capable process resolves into its real multi-bar shape instead of
  // collapsing to a single column when the data band is narrow within the spec window.
  const dataRange = dataHi - dataLo;
  // √n bins, but never so many that the columns turn into unreadable slivers — see MIN_BAR_PITCH_PX.
  // Only ever REDUCES the count, so lots that already resolve well are untouched.
  const dataSpreadPx = (dataRange / range) * width;
  const bins = Math.max(1, Math.min(sqrtBins(n), Math.floor(dataSpreadPx / MIN_BAR_PITCH_PX)));
  const binSize = dataRange > 0 ? dataRange / bins : 0;
  const counts = new Array(bins).fill(0);
  for (const v of values) {
    const idx = binSize > 0 ? Math.min(bins - 1, Math.floor((v - dataLo) / binSize)) : 0;
    if (idx >= 0 && idx < bins) counts[idx] += 1;
  }
  const maxCount = Math.max(1, ...counts);

  // Column geometry is computed ONCE for the whole histogram rather than per bar: every bin spans the
  // same value width, so every column must render at the same pixel width. Carving each bar out of its
  // own bin independently left the rounding free to differ between bars.
  //
  // The width is derived from the SMALLEST pitch any two adjacent bins actually round to, not from the
  // ideal (fractional) bin width. Rounding each bin's left edge to a whole pixel makes consecutive
  // pitches differ by one — so sizing off the ideal width let the tightest pair touch, and two abutting
  // 3px columns render as one 6px block, i.e. exactly the "some bars are wider" complaint. Sizing off the
  // minimum guarantees every column keeps at least a 1px gap from its neighbour.
  const binStartPx = Array.from({ length: bins + 1 }, (_, i) => Math.round(x(dataLo + i * binSize)));
  const minPitch =
    binSize > 0 ? Math.min(...binStartPx.slice(1).map((px, i) => px - binStartPx[i])) : 0;
  const barGap = Math.min(BAR_GAP_PX, Math.max(1, Math.floor(minPitch * 0.25)));
  const barWidth = Math.max(minPitch - barGap, 1);

  // The normal curve the values imply, sampled across the drawing extent and scaled from a density into
  // counts (× n × binSize) so it shares the columns' vertical scale. Skipped when the fit is undefined:
  // fewer than 2 values, or no spread (every value identical — the degenerate single-column case).
  const fit: [number, number][] = [];
  if (n >= 2 && binSize > 0) {
    const { mean, sd } = lotStats(values, lsl ?? null, usl ?? null);
    if (sd > 0) {
      const scale = (n * binSize) / (sd * Math.sqrt(2 * Math.PI));
      const step = range / (FIT_CURVE_SAMPLES - 1);
      for (let i = 0; i < FIT_CURVE_SAMPLES; i += 1) {
        const v = min + i * step;
        const z = (v - mean) / sd;
        fit.push([v, scale * Math.exp(-0.5 * z * z)]);
      }
    }
  }
  // A tight distribution can peak above the tallest column; let the curve set the ceiling both share, so
  // its apex is never clipped at the top of the card.
  const yMax = fit.reduce((m, [, c]) => Math.max(m, c), maxCount);
  const y = (count: number) => height - (count / yMax) * height;
  const fitPath = fit.map(([v, c], i) => `${i ? 'L' : 'M'}${x(v).toFixed(2)},${y(c).toFixed(2)}`).join(' ');

  return (
    <div ref={hostRef} style={{ position: 'relative', width: '100%', height: '100%' }}>
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      style={{ display: 'block', width: '100%', height: '100%' }}
    >
      {/* Full-bleed teal panel so the histogram's background matches the full width of the run-chart
          above; the LSL/USL lines below mark the actual tolerance limits within it. */}
      {hasSpec && (
        <>
          <rect x={0} y={0} width={width} height={height} fill="rgba(34,197,94,0.12)" />
          {/* Same weight as the LSL/USL verticals, and skipped when it coincides with one — see
              BandSparkline / nominalIsDistinct. */}
          {nominalIsDistinct(nominal, lsl, usl) && nominal != null && (
            <line
              x1={x(nominal)}
              y1={0}
              x2={x(nominal)}
              y2={height}
              stroke="rgb(148,163,184)"
              strokeWidth={1}
              strokeDasharray="3 3"
              opacity={0.8}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </>
      )}
      {counts.map((count, i) => {
        if (count === 0) return null;
        const lower = dataLo + i * binSize;
        const upper = binSize > 0 ? dataLo + (i + 1) * binSize : dataLo;
        const center = binSize > 0 ? (lower + upper) / 2 : dataLo;
        const x0 = x(lower);
        // binSize 0 → every value identical: there is no natural width, so give the column a readable
        // fixed one centred on the value rather than a hairline nobody can see.
        const w = binSize > 0 ? barWidth : DEGENERATE_BAR_W;
        // Anchored on the bin's own rounded left edge (binStartPx) so the columns stay put over the value
        // axis instead of drifting off the fit curve, while the shared width above keeps the gaps.
        const barX = binSize > 0 ? binStartPx[i] : Math.round(x0 - DEGENERATE_BAR_W / 2);
        const barH = height - y(count);
        const oos = hasSpec && (center < lsl! || center > usl!);
        return (
          <rect
            key={i}
            x={barX}
            y={height - barH}
            width={w}
            height={barH}
            fill={oos ? 'var(--danger)' : 'var(--accent)'}
            opacity={oos ? 0.9 : 0.85}
            // Whole-pixel geometry already; crispEdges keeps the rasteriser from softening one edge and
            // making an otherwise-identical column look a pixel narrower than its neighbour.
            shapeRendering="crispEdges"
          />
        );
      })}
      {/* The normal fit, drawn over the columns. non-scaling-stroke because preserveAspectRatio="none"
          stretches the viewBox to the card and would otherwise smear the line unevenly. */}
      {fitPath && (
        <path
          d={fitPath}
          fill="none"
          stroke={FIT_CURVE_LINE}
          strokeWidth={1}
          opacity={0.7}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {/* LSL / USL as green dashed verticals, matching the run-chart's band edges — a limit marks where
          the OK zone ends, it is not itself a failure. See BandSparkline for why red left these. */}
      {hasSpec &&
        [lsl!, usl!].map((v, i) => (
          <line
            key={i}
            x1={x(v)}
            y1={0}
            x2={x(v)}
            y2={height}
            stroke="var(--success)"
            strokeWidth={1}
            strokeDasharray="3 3"
            opacity={0.8}
            vectorEffect="non-scaling-stroke"
          />
        ))}
    </svg>
      {/* LSL/USL values printed at their band-edge lines — inward of each line (LSL right of it, USL left of
          it) so they stay inside the panel — and at the top, clear of the columns' baseline. */}
      {hasSpec && (
        <>
          <span style={{ ...LIMIT_LABEL_STYLE, top: 2, left: `${(x(lsl!) / width) * 100}%`, marginLeft: 2 }}>
            {formatLimit(lsl!, nominal, lsl, usl)}
          </span>
          <span style={{ ...LIMIT_LABEL_STYLE, top: 2, right: `${100 - (x(usl!) / width) * 100}%`, marginRight: 2 }}>
            {formatLimit(usl!, nominal, lsl, usl)}
          </span>
        </>
      )}
    </div>
  );
}
