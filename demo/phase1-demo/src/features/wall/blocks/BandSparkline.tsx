import { formatLimit, LIMIT_LABEL_STYLE } from './limitLabel';
import { nominalIsDistinct } from './lotCardMapper';

interface Props {
  values: number[];
  // lsl/usl null/absent → no tolerance window: render just the value line (no band, no OOS dots).
  // `nominal` is optional WITHIN a window: a one-sided callout (e.g. 11.098 -0.04/-0.15) has real
  // limits but no storable nominal (it falls outside its own window), and must still show its band.
  nominal?: number | null;
  lsl?: number | null;
  usl?: number | null;
  width?: number;
  height?: number;
  /** Draw dashed LSL/USL lines at the band edges, matching the companion histogram (IQC pairing). */
  showLimits?: boolean;
}

/** Line reaches the full cell width at this many points; fewer points → a proportionally shorter
 *  line (anchored left). The tolerance band always spans the full width regardless of point count. */
const FULL_AT = 8;

/** IQC/OQC lot-card sparkline. With a tolerance window: full-width band + dashed nominal + polyline +
 *  red OOS dots. Without one (an attribute/no-tolerance dimension): a plain value line auto-scaled to
 *  its own range. Responsive (fills its flex cell via width/height 100% + non-scaling strokes), ports
 *  mockup spark(). The `width`/`height` props are the viewBox coordinate space, not pixels. */
export default function BandSparkline({ values, nominal, lsl, usl, width = 180, height = 40, showLimits = false }: Props) {
  // The band is defined by its EDGES, so nominal is not part of the gate — requiring it blanked the
  // limits on every one-sided spec, which are exactly the specs whose limits matter most.
  const hasBand = lsl != null && usl != null;
  // Include the band bounds in the y-scale only when there is a band; otherwise fit the values alone.
  const lo = hasBand ? Math.min(lsl, ...values) : Math.min(...values);
  const hi = hasBand ? Math.max(usl, ...values) : Math.max(...values);
  const pad = (hi - lo) * 0.12 || 1;
  const min = lo - pad, max = hi + pad;
  const range = max - min || 1;
  const y = (v: number) => height - ((v - min) / range) * height;
  // Fixed step so the LINE length tracks the point count; clamp the denominator so a series longer
  // than FULL_AT still fits exactly. The BAND below uses the full viewBox width unconditionally.
  const stepX = width / (Math.max(FULL_AT, values.length) - 1);
  const linePath = values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * stepX).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ');
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      style={{ display: 'block', width: '100%', height: '100%' }}
    >
      {/* USL/LSL are the EDGES of the green in-spec band, so they are drawn in --success, not --danger.
          Red limit lines meant every chart on the wall carried red at all times, even on a perfect
          month — which taught the line to stop reading red as "NG". Red is now spent only on the
          out-of-spec points below, so it stays rare enough to mean something across the room. */}
      {hasBand && (
        <>
          <rect x={0} y={y(usl)} width={width} height={Math.max(0, y(lsl) - y(usl))} fill="rgba(34,197,94,0.12)" />
          {/* Same weight as the limits (opacity .8, 1px, 3-3 dash) — at TV distance the old .5 alpha
              vanished. Slate, not green: green is the band edge's colour and a green centre line would
              read as a third limit. Drawn under the limits, and skipped entirely when it coincides with
              one (see nominalIsDistinct) — a spec's target only earns a line where it isn't a bound. */}
          {nominalIsDistinct(nominal, lsl, usl) && nominal != null && (
            <line
              x1={0}
              y1={y(nominal)}
              x2={width}
              y2={y(nominal)}
              stroke="rgb(148,163,184)"
              strokeWidth={1}
              strokeDasharray="3 3"
              opacity={0.8}
              vectorEffect="non-scaling-stroke"
            />
          )}
          {showLimits &&
            [usl, lsl].map((v, i) => (
              <line
                key={i}
                x1={0}
                y1={y(v)}
                x2={width}
                y2={y(v)}
                stroke="var(--success)"
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.8}
                vectorEffect="non-scaling-stroke"
              />
            ))}
        </>
      )}
      <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      {/* A single sample has no segment to stroke — the path is a bare moveto, which paints NOTHING, so
          the card read as "no data" when the lot had exactly one measurement. Mark the point instead. */}
      {values.length === 1 && (
        <circle cx={0} cy={y(values[0])} r={2.5} fill="var(--accent)" vectorEffect="non-scaling-stroke" />
      )}
      {hasBand &&
        values.map((v, i) =>
          v < lsl! || v > usl! ? (
            <circle key={i} data-oos="true" cx={i * stepX} cy={y(v)} r={2.5} fill="var(--danger)" vectorEffect="non-scaling-stroke" />
          ) : null,
        )}
    </svg>
      {/* USL/LSL values printed at their band-edge lines (right edge, tucked just inside the chart). */}
      {hasBand && showLimits && (
        <>
          <span style={{ ...LIMIT_LABEL_STYLE, right: 2, top: `${(y(usl) / height) * 100}%`, marginTop: 1 }}>
            {formatLimit(usl, nominal, lsl, usl)}
          </span>
          <span
            style={{ ...LIMIT_LABEL_STYLE, right: 2, top: `${(y(lsl) / height) * 100}%`, transform: 'translateY(-100%)', marginTop: -1 }}
          >
            {formatLimit(lsl, nominal, lsl, usl)}
          </span>
        </>
      )}
    </div>
  );
}
