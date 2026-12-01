import ReactECharts from 'echarts-for-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import BlockFrame from './BlockFrame';
import BlockEmptyState from './BlockEmptyState';
import KpiStrip from './KpiStrip';
import TargetCaption from './TargetCaption';
import { monthBadge } from './monthBadge';
import GaugeChart from '@/components/charts/GaugeChart';
import { CHART_COLORS } from '@/components/charts/echartsTheme';
import type { ComparisonOp } from '@/api/settings/operator';

export interface IpqcData {
  /** Pass rate okCount / (okCount + ngCount), 0..100 — NOT the measured/planned progress below. */
  okPercent: number;
  /** Measured lots = okCount + ngCount over ALL machines (see toIpqcData); machines[].done counts
   *  the same lots but only for the 6 displayed machines, so the two can differ slightly. */
  totalDone: number;
  totalPlanned: number;
  /** Verdict counts for the month. ok + ng == totalDone, but warnCount OVERLAPS both (a passing lot
   *  with a near-tolerance dimension is in okCount AND warnCount), so the three do NOT sum to
   *  totalDone — see IpqcSummaryDto. Showing them as three separate readouts rather than one stacked
   *  total is what keeps that honest. */
  okCount: number;
  warnCount: number;
  ngCount: number;
  /** Settings › Hiển thị IPQC. False ⇒ the NG card is dropped and okCount already includes NG. */
  showNg: boolean;
  /** done = lots actually measured this month (from ipqc_lots); total = the plan workbook's target. */
  machines: { id: string; name: string; done: number; total: number }[];
}

/** IPQC measurement-pass target (%) from settings. Falls back to the mockup default while it loads. */
const DEFAULT_TARGET = 99.3;

export default function BlockIpqc({
  data,
  gridArea,
  target = DEFAULT_TARGET,
  operator = 'GTE',
}: {
  data: IpqcData | null;
  gridArea: string;
  target?: number;
  operator?: ComparisonOp;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const buildBarOption = (machines: IpqcData['machines']) => {
    const names = machines.map((m) => m.name);
    const doneData = machines.map((m) => ({
      value: m.done,
      // The measured portion marks progress done, NOT a pass/fail ratio — so it must not be green.
      // Every chart mark on the wall is --accent for exactly this reason: green here told a worker
      // reading the tile from across the line that these lots had passed.
      itemStyle: { color: CHART_COLORS.accent },
    }));
    const remainData = machines.map((m) => ({
      value: Math.max(0, m.total - m.done),
      itemStyle: { color: 'rgba(148,163,184,0.18)' },
    }));
    // done is measured lots while total is the plan's target, so a machine CAN overshoot its plan —
    // the axis has to follow done as well or that bar draws past the right edge of the grid.
    const axisMax = Math.max(...machines.map((m) => Math.max(m.total, m.done)), 1);

    return {
      // No x-axis number row: the narrower column cramped the "0 100 200…" ticks into an unreadable
      // overlap, and each bar already shows its own done/total label — so the axis scale is dead weight.
      // Labels off + a smaller bottom margin hand the space back to the bars.
      // Tighter left/right margins lengthen the bars (the widest, e.g. 0/420, spans more of the tile)
      // vs the original 108/96 gutters. left:100 is the floor that still fits the longest machine name
      // ("Quấn băng" ≈ 89px at 17px + ECharts' 8px label gap) without clipping the leading glyph;
      // right:88 still clears a 3-digit/3-digit label (e.g. "168/420" ≈ 76px) at 18px.
      grid: { left: 100, right: 88, top: 8, bottom: 8 },
      tooltip: { show: false },
      xAxis: {
        type: 'value',
        min: 0,
        max: axisMax,
        splitNumber: 3,
        // Lot counts are whole numbers — force integer ticks so a small axisMax
        // (e.g. 1 in an empty month) shows 0/1, not 0/0.3/0.6/0.91.
        minInterval: 1,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.18)' } },
        axisLabel: { show: false },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'category',
        data: names,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.18)' } },
        // interval:0 forces EVERY machine label to render — without it ECharts auto-skips
        // alternate category labels when the block is short, hiding half the machines.
        axisLabel: { interval: 0, color: CHART_COLORS.text, fontFamily: 'Inter', fontWeight: 500, fontSize: 17 },
        axisTick: { show: false },
      },
      series: [
        { type: 'bar', stack: 'a', barWidth: 17, data: doneData },
        {
          type: 'bar',
          stack: 'a',
          barWidth: 17,
          data: remainData,
          label: {
            show: true,
            position: 'right',
            color: CHART_COLORS.text,
            fontFamily: 'Fira Code',
            fontSize: 18,
            fontWeight: 700,
            formatter: (p: { dataIndex: number }) =>
              `${machines[p.dataIndex].done}/${machines[p.dataIndex].total}`,
          },
        },
      ],
    };
  };

  return (
    <BlockFrame
      num={5}
      title={t('wall.block.ipqc')}
      sub={monthBadge(t)}
      gridArea={gridArea}
      state="ready"
      arrow={t('wall.detail')}
      onActivate={() => navigate('/ipqc')}
      contentClassName="-mx-3 -mb-3"
    >
      {data ? (
        <>
        <div className="grid grid-cols-8 gap-2 flex-1 min-h-0">
          {/* Left: gauge (pass rate, vs. the "Mục tiêu" target) + total measured/planned across all
              machines, which sits in the gauge's open-bottom gap as a separate progress readout.
              8-col grid at 3:5 — the gauge (WIDTH-bound) keeps enough width to stay a large circle
              while the bar chart takes the larger 5/8 share so its bars run longer. */}
          <div className="col-span-3 flex flex-col justify-center">
            {/* Circle is width-bound by the col-span-3 column; a shorter height makes HEIGHT the binding
                dimension, trimming the diameter a touch without losing a whole grid column. */}
            <GaugeChart value={data.okPercent} height={168} />
            {/* One tight cluster under the gauge %: count → target, so the % and "Mục tiêu"
                stay visually paired instead of split by the total. */}
            <div className="text-center" style={{ marginTop: -30 }}>
              <div className="numeric font-semibold" style={{ fontSize: 20, color: 'var(--text)', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                <span className="mr-1 text-[15px] font-normal" style={{ color: 'var(--muted)' }}>
                  {t('wall.ipqc.total')}
                </span>
                {`${data.totalDone}/${data.totalPlanned}`}
              </div>
              <div className="text-[17px]" style={{ color: 'var(--muted)', marginTop: 2, whiteSpace: 'nowrap' }}>
                <TargetCaption i18nKey="wall.ipqc.target" value={target} operator={operator} />
              </div>
            </div>
          </div>

          {/* Right: header + horizontal stacked bar per machine */}
          <div className="col-span-5 flex flex-col min-h-0">
            <div
              className="text-sm uppercase tracking-wider mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('wall.ipqc.by_machine')}
            </div>
            {/* The visible name + done/total labels are drawn by ECharts on the bar canvas (see
                buildBarOption, position:'right'). This off-screen list mirrors them as real DOM text
                so screen readers — and tests — can read values that canvas text doesn't expose.
                Each <li> contains a real <button> so keyboard/SR users and tests can navigate. */}
            <ul className="sr-only" aria-label="machine-list">
              {data.machines.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    data-machine={m.id}
                    className="machine-link"
                    onClick={(e) => {
                      e.stopPropagation(); // deep-link to this machine, not the panel's /ipqc
                      navigate('/ipqc?machine=' + m.id);
                    }}
                  >
                    <span className="machine-name">{m.name}</span>
                    {' '}
                    <span className="machine-ratio">{m.done}/{m.total}</span>
                  </button>
                </li>
              ))}
            </ul>
            {/* Stop the canvas's DOM click from bubbling to the clickable panel — the bar's
                own ECharts handler deep-links to the clicked machine instead of /ipqc. */}
            <div className="flex-1 min-h-0" onClick={(e) => e.stopPropagation()}>
              <ReactECharts
                option={buildBarOption(data.machines)}
                style={{ height: '100%', minHeight: 120 }}
                notMerge
                onEvents={{
                  click: (p: { dataIndex: number }) =>
                    navigate('/ipqc?machine=' + data.machines[p.dataIndex].id),
                }}
              />
            </div>
          </div>
        </div>

        {/* Verdict readout, full tile width: the 3/8 gauge column is ~150px — far too narrow to
            line up three legible cards at kiosk distance, and the bar chart is the one thing that
            must not lose height. Same KpiStrip the IQC/OQC tiles use, so the three tiles read as
            one wall. */}
        <KpiStrip
          className="px-3 pb-3 pt-1"
          kpis={[
            // Same drill-down as the △ card below: the overview tabs one machine at a time, so these
            // land on JAM (the default tab) with the Đánh giá filter on — a starting point, not the
            // all-machine sum the card shows.
            {
              label: t('wall.ipqc.kpi_ok'),
              value: data.okCount,
              tone: 'green',
              onClick: () => navigate('/ipqc?machine=JAM&result=ok'),
            },
            ...(data.showNg
              ? [{
                  label: t('wall.ipqc.kpi_ng'),
                  value: data.ngCount,
                  tone: 'red' as const,
                  pulse: data.ngCount > 0,
                  onClick: () => navigate('/ipqc?machine=JAM&result=ng'),
                }]
              : []),
            {
              // △ instead of the words "Sát NG": the same glyph the IQC/OQC tiles and the factory's
              // own phán định column use, and it survives the tile's narrow third of a column.
              label: (
                <span className="glow-yellow" style={{ fontSize: 20, lineHeight: 1, fontWeight: 700 }}>
                  △
                </span>
              ),
              value: data.warnCount,
              tone: 'yellow',
              // Drill into the Sát NG list. The overview tabs one machine at a time, so this lands on
              // JAM (the default tab) with the △ filter on — a starting point, not the all-machine sum.
              onClick: () => navigate('/ipqc?machine=JAM&result=warn'),
            },
          ]}
        />
        </>
      ) : (
        <BlockEmptyState />
      )}
    </BlockFrame>
  );
}
