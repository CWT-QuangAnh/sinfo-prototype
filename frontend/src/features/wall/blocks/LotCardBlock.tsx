import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import GaugeChart from '@/components/charts/GaugeChart';
import BlockFrame from './BlockFrame';
import BandSparkline from './BandSparkline';
import BandHistogram from './BandHistogram';
import KpiStrip from './KpiStrip';
import { specDecimals } from './lotCardMapper';
import { lotStats } from './lotStats';
import type { KpiCard } from './KpiStrip';
import type { LotCard } from './IqcBlock';

/** Last measured value, formatted at the spec's precision (mirrors the mockup's vals[last].toFixed).
 *  With no nominal (a no-tolerance line card), fall back to the value's own precision, capped at 3dp. */
function lastValue(lot: LotCard): string {
  if (lot.values.length === 0) return '';
  const last = lot.values[lot.values.length - 1];
  const decimals =
    lot.nominal != null
      ? specDecimals(lot.nominal, lot.lsl, lot.usl)
      : Math.min((String(last).split('.')[1] ?? '').length, 3);
  return last.toFixed(decimals);
}

interface LotCardBlockProps {
  num: number;
  title: string;
  arrow?: string;
  /** Right-aligned header badge (e.g. current-month label), forwarded to BlockFrame. */
  sub?: string;
  gridArea: string;
  gaugeValue: number;
  gaugeCaption: ReactNode;
  kpis: KpiCard[];
  lots: LotCard[];
  /** Forwarded to BlockFrame: makes the whole tile clickable → the block's detail screen. */
  onActivate?: () => void;
  /** When set, each position row becomes a button that drills into that position's SPC screen. */
  onLotClick?: (lot: LotCard) => void;
  /** When true, each row shows a distribution histogram beside the run-chart, sharing its value axis.
   *  Used by IQC and OQC — both render a few tall side-by-side columns (run-chart over histogram). */
  showHistogram?: boolean;
}

const STATUS_COLOR: Record<LotCard['status'], string> = {
  ok: 'var(--success)',
  warn: 'var(--warn)',
  ng: 'var(--danger)',
};

/** Capability colour, on the SAME thresholds the SPC detail screen rates Cpk by (see cpkRatingClass:
 *  ≥1.33 capable, ≥1.0 marginal, else incapable) — the wall must not invent a second scale. */
function cpkColor(v: number): string {
  if (v >= 1.33) return 'var(--success)';
  if (v >= 1.0) return 'var(--warn)';
  return 'var(--danger)';
}

/** Per-dimension capability, over the values THIS card plots. "—" when undefined (no spec window, or a
 *  constant series) rather than a fabricated index — see lotStats. */
function CpkBadge({ lot }: { lot: LotCard }) {
  const { cpk } = lotStats(lot.values, lot.lsl, lot.usl);
  return (
    <span className="numeric" style={{ fontSize: 13, whiteSpace: 'nowrap', flexShrink: 0 }}>
      <span style={{ color: 'var(--muted-2)' }}>Cpk </span>
      <span style={{ color: cpk == null ? 'var(--muted-2)' : cpkColor(cpk), fontWeight: 700 }}>
        {cpk == null ? '—' : cpk.toFixed(2)}
      </span>
    </span>
  );
}

export default function LotCardBlock({
  num,
  title,
  arrow,
  sub,
  gridArea,
  gaugeValue,
  gaugeCaption,
  kpis,
  lots,
  onActivate,
  onLotClick,
  showHistogram = false,
}: LotCardBlockProps) {
  const { t } = useTranslation();
  return (
    <BlockFrame num={num} title={title} sub={sub} gridArea={gridArea} state="ready" arrow={arrow} onActivate={onActivate}>
      {/* Header: Gauge + KPI strip */}
      <div className="flex gap-2 mb-2" style={{ height: 104 }}>
        {/* Gauge column */}
        <div style={{ width: 128, height: 104, flexShrink: 0, position: 'relative' }}>
          <GaugeChart value={gaugeValue} height={104} />
          <div
            className="text-center"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 2,
              fontSize: 18,
              color: 'var(--muted)',
              lineHeight: 1,
            }}
          >
            {gaugeCaption}
          </div>
        </div>

        {/* KPI cards strip */}
        <KpiStrip kpis={kpis} className="flex-1" />
      </div>

      {/* Lot cards. Histogram mode lays the (few) dimensions out side by side, each a tall column with
          its run-chart stacked over its histogram; otherwise a compact vertical stack of rows. */}
      <div
        className={showHistogram ? 'grid gap-2 flex-1' : 'flex flex-col gap-1 flex-1'}
        style={showHistogram ? { gridTemplateColumns: `repeat(${Math.max(1, lots.length)}, minmax(0, 1fr))` } : undefined}
      >
        {lots.map((lot, i) => {
          const clickable = !!onLotClick;
          const handleClick = (e: React.MouseEvent | React.KeyboardEvent) => {
            // Stop the click from bubbling to BlockFrame's whole-tile onActivate (→ overview);
            // a position row must drill into THAT position's SPC, not the vertical overview.
            e.stopPropagation();
            onLotClick?.(lot);
          };
          return (
          <div
            // Key by sku + dimension + index: one component (sku) can have several measured
            // dimensions on the wall, so sku alone is NOT unique and collides React keys.
            key={`${lot.sku}:${lot.dimension}:${i}`}
            className={`stat-card flex ${showHistogram ? 'flex-col' : 'items-center'} gap-2 flex-1`}
            // maxHeight caps a row at one IQC row's height so a non-histogram block with few cards
            // keeps compact rows stacked at the top with empty space below, instead of stretching each
            // card tall to fill. flex-1 + min-h-0 still shrink rows to fit when a block has many.
            // Bumped 50→64 with the 5→4 card count so each of the fewer cards reads larger on the wall.
            // Histogram mode is a full-height column (info over run-chart over histogram), so drop the
            // per-row height cap and let each column fill; otherwise keep the compact 64px row cap.
            style={{ padding: '6px 10px', minWidth: 0, minHeight: 0, maxHeight: showHistogram ? undefined : 64, cursor: clickable ? 'pointer' : undefined }}
            {...(clickable
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': t('wall.lot.open_spc', { sku: lot.sku, dimension: lot.dimension }),
                  onClick: handleClick,
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleClick(e);
                    }
                  },
                }
              : {})}
          >
            {/* Info: 2 lines. Fixed 250px beside the chart in row mode; full-width header in column mode. */}
            <div
              className="flex flex-col"
              style={{ width: showHistogram ? '100%' : 250, flexShrink: 0, gap: 2, minWidth: 0 }}
            >
              <div className="flex items-center gap-1.5" style={{ minWidth: 0 }}>
                <span
                  style={{
                    flexShrink: 0,
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: STATUS_COLOR[lot.status],
                    boxShadow: `0 0 6px ${STATUS_COLOR[lot.status]}`,
                  }}
                />
                <span
                  className="numeric"
                  style={{
                    color: 'var(--text)',
                    fontWeight: 700,
                    fontSize: 16,
                    letterSpacing: '-0.03em',
                    lineHeight: 1.1,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {lot.sku}
                </span>
                <span
                  style={{
                    fontSize: 14,
                    color: 'var(--text)',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    minWidth: 0,
                    // With a trailing token following (OQC lot number / IQC inspection date), the
                    // NCC code is content-sized so that token sits right after it; alone it fills
                    // the row and ellipsizes.
                    ...(lot.lotNo || lot.dateLabel ? { flexShrink: 0 } : { flex: 1 }),
                  }}
                >
                  {lot.model}
                </span>
                {/* Trailing token right after the NCC code, same colour/weight — OQC's lot number or
                    IQC's inspection date (ngày KT). One shared slot so IQC mirrors the OQC layout. */}
                {(lot.lotNo || lot.dateLabel) && (
                  <span
                    className="numeric"
                    style={{
                      fontSize: 14,
                      color: 'var(--text)',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    {lot.lotNo ?? lot.dateLabel}
                  </span>
                )}
              </div>
              <div
                className="flex items-baseline gap-2"
                style={{ fontSize: 14, color: 'var(--muted)', whiteSpace: 'nowrap' }}
              >
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    minWidth: 0,
                    flex: 1,
                  }}
                >
                  {[lot.position, lot.dimension].filter(Boolean).join(' · ')}{' '}
                  {/* Histogram mode prints LSL/USL directly on BOTH charts below, so repeating the spec
                      here is a third copy — and it stole the width Cpk needs, ellipsizing itself to
                      "28…". Row mode has no charts carrying the limits, so it keeps the spec. */}
                  {!showHistogram && (
                    <span className="numeric" style={{ color: 'var(--muted-2)' }}>
                      {lot.spec}
                    </span>
                  )}
                </span>
                {/* Capability for this dimension, between the spec and the reading it rates. Only in
                    histogram mode: the compact row layout has no room and would ellipsize the spec. */}
                {showHistogram && <CpkBadge lot={lot} />}
                {/* Last measured value, right-aligned + bold (mockup line 754). */}
                <span className="numeric" style={{ color: 'var(--text)', fontWeight: 700, fontSize: 18 }}>
                  {lastValue(lot)}
                </span>
              </div>
            </div>

            {/* Charts. Row mode: just the run-chart beside the info. Column mode (histogram): run-chart
                stacked over the distribution histogram, both full-width and sharing one value axis.
                Keep DEFINITE heights — the SVGs have no width/height attrs, so a percentage height would
                fall back to their intrinsic size and balloon the card. */}
            {showHistogram ? (
              <div className="flex flex-col flex-1" style={{ minWidth: 0, gap: 4 }}>
                <div className="flex-1" style={{ minWidth: 0, minHeight: 0 }}>
                  <BandSparkline values={lot.values} nominal={lot.nominal} lsl={lot.lsl} usl={lot.usl} showLimits />
                </div>
                <div className="flex-1" style={{ minWidth: 0, minHeight: 0 }}>
                  <BandHistogram values={lot.values} nominal={lot.nominal} lsl={lot.lsl} usl={lot.usl} />
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center" style={{ minWidth: 0, height: 44 }}>
                <BandSparkline values={lot.values} nominal={lot.nominal} lsl={lot.lsl} usl={lot.usl} />
              </div>
            )}
          </div>
          );
        })}
      </div>
    </BlockFrame>
  );
}
