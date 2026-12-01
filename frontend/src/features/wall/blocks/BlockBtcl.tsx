import ReactECharts from 'echarts-for-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import BlockFrame from './BlockFrame';
import BlockEmptyState from './BlockEmptyState';
import TargetCaption from './TargetCaption';
import { monthBadge } from './monthBadge';
import { buildRatioGaugeOption } from '@/components/charts/options/gauge';
import type { ComparisonOp } from '@/api/settings/operator';

export interface BtclData {
  ratio: number;
  rows: { type: string; btcl: number; ttcl: number }[];
  total: { btcl: number; ttcl: number };
}

/** Max-defect-rate target (%) from settings. Falls back to the mockup default while it loads. */
const DEFAULT_MAX_DEFECT_RATE = 0.5;

export default function BlockBtcl({
  data,
  gridArea,
  target = DEFAULT_MAX_DEFECT_RATE,
  operator = 'LTE',
}: {
  data: BtclData | null;
  gridArea: string;
  target?: number;
  operator?: ComparisonOp;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  return (
    <BlockFrame
      num={2}
      title={t('wall.block.btcl')}
      // JA title "品質異常・品質情報" is longer than the narrow tile; shrink just this header so it
      // and the month badge stay on one line. VI ("BTCL & TTCL") is short and keeps the default size.
      titleClassName={i18n.language === 'ja' ? 'panel-title--btcl-ja' : undefined}
      gridArea={gridArea}
      state="ready"
      arrow="↗ Xem chi tiết"
      sub={monthBadge(t)}
      onActivate={() => navigate('/btcl')}
    >
      {data ? (
        <>
          {/* Ratio gauge — full width, compact */}
          {/* Gauge radius is bound by the SHORTER dimension. This tile is wide but short, and flex was
              squashing the chart to ~89px (arc radius ~44px) — a tiny ring lost in horizontal slack.
              Pin a taller height and DON'T let flex shrink it, then push radius past 100% + scale the
              readout so the arc fills the width. The table below is tightened to lend back the height. */}
          <ReactECharts
            option={buildRatioGaugeOption(data.ratio, target, 0.8, 1.0, 'BTCL', {
              // The arc's top sits at center - radius/2 (radius is height-bound here), so radius must
              // stay under 2×center or the ring is clipped by the canvas edge — 122% cut it by ~1.4px.
              // 115% leaves a few px for the progress cap's glow.
              radius: '115%',
              center: ['50%', '60%'],
              arcWidth: 13,
              detailBase: 46,
              titleSize: 18,
              titleOffset: '54%',
            })}
            style={{ height: 140, flexShrink: 0 }}
            notMerge
          />
          <div className="text-center text-[18px] mt-1" style={{ color: 'var(--muted)' }}>
            <TargetCaption i18nKey="wall.btcl.target" value={target} operator={operator} />
          </div>

          {/* Error-type table */}
          <div className="stat-card p-2 flex flex-col mt-1 flex-1">
            <div className="flex-1 flex flex-col justify-center">
              <table className="w-full text-[18px]" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(148,163,184,0.14)' }}>
                    <th
                      className="text-left uppercase tracking-wider font-semibold pb-1"
                      style={{ color: 'var(--muted)', fontSize: 14 }}
                    >
                      {t('wall.btcl.col_type')}
                    </th>
                    <th
                      className="text-right uppercase tracking-wider font-semibold pb-1"
                      style={{ color: 'var(--muted)', fontSize: 14 }}
                    >
                      {t('wall.btcl.col_btcl')}
                    </th>
                    <th
                      className="text-right uppercase tracking-wider font-semibold pb-1"
                      style={{ color: 'var(--muted)', fontSize: 14 }}
                    >
                      {t('wall.btcl.col_ttcl')}
                    </th>
                  </tr>
                </thead>
                <tbody className="numeric">
                  {data.rows.map((row) => (
                    <tr key={row.type}>
                      <td className="py-0.5" style={{ color: 'var(--text)' }}>{row.type}</td>
                      <td className="py-0.5 text-right font-bold" style={{ color: 'var(--text)', fontSize: 26 }}>{row.btcl}</td>
                      <td className="py-0.5 text-right font-bold" style={{ color: 'var(--text)', fontSize: 26 }}>{row.ttcl}</td>
                    </tr>
                  ))}
                  <tr style={{ borderTop: '1px solid rgba(148,163,184,0.14)' }}>
                    <td
                      className="pt-1 uppercase tracking-wider"
                      style={{ color: 'var(--accent)', fontSize: 18, fontWeight: 700 }}
                    >
                      {t('wall.btcl.total')}
                    </td>
                    <td
                      className="pt-1 text-right font-bold"
                      style={{ color: 'var(--accent)', fontSize: 30 }}
                    >
                      {data.total.btcl}
                    </td>
                    <td
                      className="pt-1 text-right font-bold"
                      style={{ color: 'var(--accent)', fontSize: 30 }}
                    >
                      {data.total.ttcl}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <BlockEmptyState />
      )}
    </BlockFrame>
  );
}
