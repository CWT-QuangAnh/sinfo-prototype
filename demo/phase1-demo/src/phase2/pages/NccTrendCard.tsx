// ─── SPC: TB NCC ⇄ TB nội bộ qua các lô (mục 3, nhiều lô) ───────────────────
// Mỗi cột = 1 ngày sản xuất có file số đo NCC. Đường cam đứt = trung bình NCC báo; đường xanh = trung bình nội bộ đo
// lô cùng ngày. Ngày chỉ có số NCC (chưa có lô nội bộ) → chỉ có điểm cam. LSL / USL bản vẽ = đỏ.

import { useNavigate } from 'react-router-dom';
import type { EChartsOption } from 'echarts';
import EChart from '@/components/charts/EChart';
import { AXIS_LABEL_SM, AXIS_STYLE, CHART_COLORS, TOOLTIP_BASE } from '@/components/charts/echartsTheme';
import { decimalsOf } from '../logic';
import { nccTrendOf } from '../spc';
import { fmtDate } from '../components/bits';
import { useTr } from '../i18n';
import type { P2Item, P2Product, P2Sheet } from '../types';

const NCC_COLOR = '#FB923C';
const OURS_COLOR = '#38BDF8';

export default function NccTrendCard({ product, item, sheets }: { product: P2Product; item: P2Item; sheets: P2Sheet[] }) {
  const tr = useTr();
  const navigate = useNavigate();
  const pts = nccTrendOf(product, item, sheets);
  if (product.type !== 'IQC') return null;
  if (pts.length === 0) {
    return (
      <div className="panel p-4 mb-4">
        <div className="section-label">{tr('TB NCC ⇄ TB nội bộ theo lô', '仕入先平均 ⇄ 社内平均 (ロット別)')}</div>
        <div className="hint mt-1">{tr('Chưa có số đo NCC cho hạng mục này.', 'この項目の仕入先測定値なし。')}</div>
      </div>
    );
  }
  const d = decimalsOf(item) + 1;
  const tol = item.lsl != null && item.usl != null ? item.usl - item.lsl : null;
  const paired = pts.filter((p) => p.nccMean != null && p.ourMean != null);
  const gaps = paired.map((p) => (tol ? ((p.ourMean! - p.nccMean!) / tol) * 100 : 0));
  const avgGap = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
  const maxGap = gaps.length ? gaps.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)) : null;
  const over = gaps.filter((g) => Math.abs(g) > 10).length;

  const all = [...pts.flatMap((p) => [p.nccMean, p.ourMean]).filter((v): v is number => v != null), ...(item.lsl != null ? [item.lsl] : []), ...(item.usl != null ? [item.usl] : [])];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo || 1) * 0.1;
  const lim = (y: number, name: string) => ({ yAxis: y, lineStyle: { color: CHART_COLORS.danger, type: 'solid' as const }, label: { formatter: `${name} ${y.toFixed(d)}`, color: CHART_COLORS.danger, fontSize: 10, position: 'insideEndTop' as const } });

  const option: EChartsOption = {
    grid: { left: 64, right: 24, top: 30, bottom: 50 },
    legend: { data: [tr('TB NCC', '仕入先平均'), tr('TB nội bộ', '社内平均')], textStyle: { color: CHART_COLORS.muted, fontSize: 11 }, top: 0, left: 64 },
    tooltip: {
      ...TOOLTIP_BASE,
      formatter: (ps: unknown) => {
        const p = pts[(ps as { dataIndex: number }[])[0].dataIndex];
        const gap = p.nccMean != null && p.ourMean != null && tol ? ((p.ourMean - p.nccMean) / tol) * 100 : null;
        return [
          `<b>${tr('Ngày SX', '製造日')} ${fmtDate(p.date)}</b>`,
          `<span style="color:${NCC_COLOR}">◆</span> NCC: ${p.nccMean?.toFixed(d) ?? '—'} (n ${p.nccN})`,
          `<span style="color:${OURS_COLOR}">■</span> ${tr('Nội bộ', '社内')}: ${p.ourMean?.toFixed(d) ?? '—'}${p.ourN ? ` (n ${p.ourN} · ${p.ourLabel})` : ` · ${tr('chưa có lô', 'ロットなし')}`}`,
          gap != null ? `${tr('Lệch', '差')}: ${gap > 0 ? '+' : ''}${gap.toFixed(1)}% ${tr('dung sai', '公差')}` : '',
        ].filter(Boolean).join('<br/>');
      },
    },
    xAxis: { type: 'category', data: pts.map((p) => fmtDate(p.date).slice(0, 5)), axisLabel: { ...AXIS_LABEL_SM, rotate: pts.length > 14 ? 40 : 0 }, axisLine: AXIS_STYLE.axisLine },
    yAxis: { type: 'value', min: Number((lo - pad).toFixed(6)), max: Number((hi + pad).toFixed(6)), axisLabel: { ...AXIS_LABEL_SM, formatter: (v: number) => v.toFixed(d) }, splitLine: AXIS_STYLE.splitLine },
    series: [
      {
        name: tr('TB nội bộ', '社内平均'),
        type: 'line',
        data: pts.map((p) => (p.ourMean == null ? null : Number(p.ourMean.toFixed(6)))),
        connectNulls: true,
        symbol: 'rect',
        symbolSize: 8,
        lineStyle: { color: OURS_COLOR, width: 2 },
        itemStyle: { color: OURS_COLOR },
        markLine: { symbol: 'none', silent: true, data: [...(item.usl != null ? [lim(item.usl, 'USL')] : []), ...(item.lsl != null ? [lim(item.lsl, 'LSL')] : [])] },
      },
      {
        name: tr('TB NCC', '仕入先平均'),
        type: 'line',
        data: pts.map((p) => (p.nccMean == null ? null : Number(p.nccMean.toFixed(6)))),
        connectNulls: true,
        symbol: 'diamond',
        symbolSize: 10,
        lineStyle: { color: NCC_COLOR, width: 2, type: 'dashed' },
        itemStyle: { color: NCC_COLOR },
      },
    ],
  };

  return (
    <div className="panel p-4 mb-4">
      <div className="flex items-center gap-3 flex-wrap mb-1">
        <span className="section-label">{tr('TB NCC ⇄ TB nội bộ theo lô', '仕入先平均 ⇄ 社内平均 (ロット別)')}</span>
        <span className="hint">{tr(`${pts.length} ngày sản xuất có số NCC · ${paired.length} ngày có cả lô nội bộ`, `仕入先データ ${pts.length} 日 · 社内ロットあり ${paired.length} 日`)}</span>
        <div className="ml-auto flex gap-4 numeric" style={{ fontSize: 13 }}>
          <span>{tr('Lệch TB', '平均差')}: <b className={avgGap != null && Math.abs(avgGap) > 10 ? 'val-out' : ''}>{avgGap == null ? '—' : `${avgGap > 0 ? '+' : ''}${avgGap.toFixed(1)}%`}</b></span>
          <span>{tr('Lệch lớn nhất', '最大差')}: <b className={maxGap != null && Math.abs(maxGap) > 10 ? 'val-out' : ''}>{maxGap == null ? '—' : `${maxGap > 0 ? '+' : ''}${maxGap.toFixed(1)}%`}</b></span>
          <span>{tr('Lô lệch > 10%', '差>10% ロット')}: <b className={over ? 'val-out' : ''}>{over}/{paired.length}</b></span>
        </div>
      </div>
      <EChart option={option} height={260} />
      <div className="flex gap-2 flex-wrap mt-2">
        {paired.slice(-12).map((p) => p.link && (
          <button key={p.date} type="button" className="chip chip-gray" style={{ cursor: 'pointer' }} onClick={() => navigate(p.link!)} title={tr('Mở lô nội bộ', '社内ロットを開く')}>
            {fmtDate(p.date).slice(0, 5)} · {p.ourLabel}
          </button>
        ))}
      </div>
    </div>
  );
}
