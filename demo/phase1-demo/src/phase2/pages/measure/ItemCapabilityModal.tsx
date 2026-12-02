// Biểu đồ kiểm soát X̄ của một hạng mục đo — mở từ nút biểu đồ ở tiêu đề cột trên lưới đo (như ItemCapabilityDialog
// của c-QMS). Mỗi điểm là trung bình các mẫu của một lô / phiếu (lô Dashboard + phiếu CWT-CQMS đã hoàn thành);
// phiếu đang mở là điểm cuối và không tham gia tính giới hạn. Giới hạn X̄-S tính từ tối đa 20 lô đã chốt gần nhất.

import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import ModalShell from '@/components/common/ModalShell';
import { AXIS_LABEL_SM, AXIS_STYLE, CHART_COLORS, TOOLTIP_BASE } from '@/components/charts/echartsTheme';
import { controlLimits, historyOf, type Subgroup } from '../../spc';
import { decimalsOf, fmtNum, numbersOf, statsOf } from '../../logic';
import { useTr } from '../../i18n';
import type { P2Item, P2Product, P2Sheet } from '../../types';

/** Số lô / phiếu đã chốt gần nhất đưa lên biểu đồ và dùng tính giới hạn (SUBGROUP_LIMIT của c-QMS). */
const SUBGROUP_LIMIT = 20;
const CURRENT_COLOR = '#FB923C';

/** c4(n) xấp xỉ, để ước lượng σ̂ = s̄ / c4. */
const c4 = (n: number) => (4 * (n - 1)) / (4 * n - 3);

function buildChart(product: P2Product, item: P2Item, sheet: P2Sheet, sheets: P2Sheet[]) {
  const statusOf = new Map(sheets.map((s) => [`p2-${s.id}`, s.status]));
  const settled = historyOf(product, item, sheets, 60)
    .filter((g) => g.key !== `p2-${sheet.id}` && g.values.length > 0)
    .filter((g) => g.source === 'p1' || statusOf.get(g.key) === 'leader' || statusOf.get(g.key) === 'manager')
    .slice(-SUBGROUP_LIMIT);
  const values = numbersOf(sheet.values[item.key]);
  const current: Subgroup | null = values.length
    ? { key: `p2-${sheet.id}`, label: sheet.code.replace(/^PKT-/, ''), date: (sheet.completedAt ?? sheet.createdAt).slice(0, 10), values, source: 'p2', link: `/p2/sheets/${sheet.id}` }
    : null;
  const limitGroups = settled.filter((g) => g.values.length >= 2);
  const limits = limitGroups.length >= 2 ? controlLimits(limitGroups, 'xs') : null;
  const groups = current ? [...settled, current] : settled;
  const outOfSpec = (v: number) => (item.lsl != null && v < item.lsl) || (item.usl != null && v > item.usl);
  return {
    groups,
    currentIndex: current ? groups.length - 1 : null,
    settledCount: settled.length,
    limits,
    sigmaHat: limits ? limits.dbar / c4(limits.n) : null,
    means: groups.map((g) => g.values.reduce((a, b) => a + b, 0) / g.values.length),
    ng: groups.map((g) => g.values.some(outOfSpec)),
    currentStats: current ? statsOf(current.values, item.lsl, item.usl) : null,
  };
}

export default function ItemCapabilityModal({ product, item, sheet, sheets, onClose }: { product: P2Product; item: P2Item; sheet: P2Sheet; sheets: P2Sheet[]; onClose: () => void }) {
  const tr = useTr();
  const navigate = useNavigate();
  const chart = useMemo(() => buildChart(product, item, sheet, sheets), [product, item, sheet, sheets]);
  const d = decimalsOf(item) + 1;
  const { groups, means, limits, currentIndex } = chart;

  const hLine = (y: number, name: string, color: string, type: 'solid' | 'dashed') => ({
    yAxis: y,
    lineStyle: { color, type, width: type === 'solid' ? 1.5 : 1 },
    label: { formatter: `${name} ${y.toFixed(d)}`, color, fontSize: 10, position: 'end' as const },
  });
  const ys = [...means, ...(item.lsl != null ? [item.lsl] : []), ...(item.usl != null ? [item.usl] : []), ...(limits ? [limits.ucl, limits.lcl] : [])];
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const pad = (hi - lo || Math.abs(hi) * 0.1 || 1) * 0.1;

  const option: EChartsOption = {
    grid: { left: 64, right: 110, top: 20, bottom: 70 },
    tooltip: {
      ...TOOLTIP_BASE,
      trigger: 'item',
      formatter: (p: unknown) => {
        const i = (p as { dataIndex: number }).dataIndex;
        const g = groups[i];
        const st = statsOf(g.values, item.lsl, item.usl);
        return `<b>${g.label}</b>${i === currentIndex ? ` · ${tr('phiếu đang mở', '表示中の検査票')}` : ''}<br/>${g.date}<br/>n ${g.values.length} · X̄ <b>${means[i].toFixed(d)}</b> · s ${fmtNum(st?.sd, d)}`;
      },
    },
    xAxis: {
      type: 'category',
      data: groups.map((g) => g.label),
      axisLabel: { ...AXIS_LABEL_SM, rotate: 35, hideOverlap: true },
      axisLine: AXIS_STYLE.axisLine,
    },
    yAxis: { type: 'value', min: Number((lo - pad).toFixed(6)), max: Number((hi + pad).toFixed(6)), axisLabel: { ...AXIS_LABEL_SM, formatter: (v: number) => v.toFixed(d) }, splitLine: AXIS_STYLE.splitLine },
    series: [
      {
        type: 'line',
        data: means.map((m, i) => ({
          value: m,
          symbolSize: i === currentIndex ? 13 : 8,
          itemStyle: { color: i === currentIndex ? CURRENT_COLOR : chart.ng[i] ? CHART_COLORS.danger : CHART_COLORS.accent },
        })),
        symbol: 'circle',
        lineStyle: { color: CHART_COLORS.accent, width: 1.5 },
        markLine: {
          symbol: 'none',
          silent: true,
          data: [
            ...(item.usl != null ? [hLine(item.usl, 'USL', CHART_COLORS.danger, 'solid')] : []),
            ...(item.lsl != null ? [hLine(item.lsl, 'LSL', CHART_COLORS.danger, 'solid')] : []),
            ...(limits
              ? [hLine(limits.ucl, 'UCL', CHART_COLORS.warn, 'dashed'), hLine(limits.xbb, 'CL', CHART_COLORS.muted, 'dashed'), hLine(limits.lcl, 'LCL', CHART_COLORS.warn, 'dashed')]
              : []),
          ],
        },
      },
    ],
  };

  const s = chart.currentStats;
  const Stat = ({ label, value }: { label: string; value: string }) => (
    <div className="card" style={{ marginBottom: 0, padding: '8px 12px' }}>
      <div className="hint">{label}</div>
      <div className="numeric font-bold">{value}</div>
    </div>
  );

  return (
    <ModalShell onClose={onClose} labelledBy="p2-cap-title" maxWidth={1080}>
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <h2 id="p2-cap-title" className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>{tr('Biểu đồ kiểm soát X̄', 'X̄ 管理図')}</h2>
          <div className="flex items-center gap-2 flex-wrap mt-1">
            <b>#{item.no} {item.name}</b>
            <span className="chip chip-cyan numeric">{item.spec}</span>
            <span className="hint numeric">{product.code}</span>
          </div>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Đóng', '閉じる')}</button>
      </div>

      {groups.length === 0 ? (
        <div className="empty-state">{tr('Hạng mục này chưa có lô / phiếu nào đo.', 'この項目はまだ測定されていません。')}</div>
      ) : (
        <>
          <div className="grid gap-2 mb-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
            <Stat label={tr('X̄ phiếu này', 'この検査票の X̄')} value={fmtNum(s?.mean, d)} />
            <Stat label={tr('s phiếu này', 'この検査票の s')} value={fmtNum(s?.sd, d)} />
            <Stat label={tr('Số mẫu đã đo', '測定済みサンプル')} value={String(s?.n ?? 0)} />
            <Stat label="CL (X̿)" value={fmtNum(limits?.xbb, d)} />
            <Stat label="σ̂" value={fmtNum(chart.sigmaHat, d)} />
            <Stat label={tr('Lô / phiếu đã chốt', '確定済みロット')} value={String(chart.settledCount)} />
          </div>
          {!limits && <div className="banner banner-info">{tr('Chưa đủ 2 lô / phiếu đã hoàn thành để chốt giới hạn kiểm soát, biểu đồ chỉ vẽ điểm.', '確定済みが 2 件未満のため管理限界なし、点のみ表示。')}</div>}
          {currentIndex === null && <div className="banner banner-info">{tr('Phiếu đang mở chưa có giá trị nào của hạng mục này.', '表示中の検査票にこの項目の値がありません。')}</div>}
          <ReactECharts
            option={option}
            style={{ height: 380 }}
            notMerge
            onEvents={{
              click: (p: { dataIndex: number }) => {
                const g = groups[p.dataIndex];
                if (!g || p.dataIndex === currentIndex) return;
                onClose();
                navigate(g.link);
              },
            }}
          />
          <div className="flex items-center gap-4 flex-wrap hint">
            <span><span style={{ color: CHART_COLORS.accent }}>●</span> {tr('Lô / phiếu đã chốt', '確定済み')}</span>
            <span><span style={{ color: CURRENT_COLOR }}>●</span> {tr('Phiếu đang mở', '表示中の検査票')}</span>
            <span><span style={{ color: CHART_COLORS.danger }}>●</span> {tr('Có mẫu ngoài dung sai', '公差外のサンプルあり')}</span>
          </div>
        </>
      )}
    </ModalShell>
  );
}
