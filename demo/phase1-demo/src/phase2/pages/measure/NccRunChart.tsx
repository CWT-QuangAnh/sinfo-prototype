// ─── Biểu đồ so số NCC báo với số nội bộ đo — 1 hạng mục, 1 lô (mục 3) ───────
//
// Theo thứ tự mẫu (run chart): trục X = mẫu 1, 2, 3…; trục Y = giá trị đo. Hai dãy chung một trục Y:
// NCC (chấm tròn cam, thứ tự như trong file DIMENSION DATA) và nội bộ (ô vuông xanh, thứ tự mẫu trên phiếu);
// mỗi bên vẽ tới số mẫu của mình. LSL / USL bản vẽ = đỏ, danh nghĩa = xám đứt, trung bình mỗi bên = đường mảnh
// cùng màu. Một bên < 3 số → báo chưa đủ để so. Lăn chuột trên biểu đồ để zoom trục giá trị.
// Port từ NccItemCompare của bản c-QMS, vẽ bằng ECharts như các biểu đồ Phase 1.

import { useState } from 'react';
import type { EChartsOption } from 'echarts';
import EChart from '@/components/charts/EChart';
import { AXIS_LABEL_SM, AXIS_STYLE, CHART_COLORS, TOOLTIP_BASE } from '@/components/charts/echartsTheme';
import { decimalsOf, fmtNum, statsOf } from '../../logic';
import type { P2Item } from '../../types';
import { useTr } from '../../i18n';

const MIN_N = 3;
const NCC_COLOR = '#FB923C';
const OURS_COLOR = '#38BDF8';

export default function NccRunChart({ item, nccValues, ourValues, diffPct }: { item: P2Item; nccValues: number[]; ourValues: number[]; diffPct: number | null }) {
  const tr = useTr();
  const [zoomKey, setZoomKey] = useState(0);
  const d = decimalsOf(item) + 1;
  const ncc = statsOf(nccValues, item.lsl, item.usl);
  const ours = statsOf(ourValues, item.lsl, item.usl);
  const n = Math.max(nccValues.length, ourValues.length);
  const enough = nccValues.length >= MIN_N && ourValues.length >= MIN_N;

  const all = [...nccValues, ...ourValues, ...(item.lsl != null ? [item.lsl] : []), ...(item.usl != null ? [item.usl] : [])];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo || Math.abs(hi) * 0.1 || 1) * 0.12;

  // Nhãn đường ngang ở mép phải; danh nghĩa đặt dưới đường, trung bình đặt trên đường để không chồng nhau.
  const line = (y: number, name: string, color: string, type: 'solid' | 'dashed' | 'dotted', width = 1, pos: 'end' | 'insideEndTop' | 'insideEndBottom' = 'end') => ({
    yAxis: y,
    lineStyle: { color, type, width },
    label: { formatter: `${name} ${y.toFixed(d)}`, color, fontSize: 10, position: pos },
  });

  const option: EChartsOption = {
    grid: { left: 64, right: 90, top: 28, bottom: 40 },
    legend: { data: [tr('NCC', '仕入先'), tr('Nội bộ', '社内')], textStyle: { color: CHART_COLORS.muted, fontSize: 11 }, top: 0, left: 64 },
    tooltip: {
      ...TOOLTIP_BASE,
      formatter: (ps: unknown) => {
        const list = ps as { seriesName: string; value: [number, number] | null; dataIndex: number; color: string }[];
        const rows = list.filter((p) => p.value).map((p) => `<span style="color:${p.color}">●</span> ${p.seriesName}: <b>${p.value![1].toFixed(d)}</b>`);
        return `${tr('Mẫu', 'サンプル')} ${list[0]?.dataIndex + 1}<br/>${rows.join('<br/>')}`;
      },
    },
    xAxis: { type: 'value', min: 0, max: n + 1, interval: 1, axisLabel: { ...AXIS_LABEL_SM, formatter: (v: number) => (v >= 1 && v <= n ? String(v) : '') }, axisLine: AXIS_STYLE.axisLine, splitLine: { show: false }, name: tr('Mẫu', 'サンプル'), nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: CHART_COLORS.muted, fontSize: 11 } },
    yAxis: { type: 'value', min: Number((lo - pad).toFixed(6)), max: Number((hi + pad).toFixed(6)), axisLabel: { ...AXIS_LABEL_SM, formatter: (v: number) => v.toFixed(d) }, splitLine: AXIS_STYLE.splitLine },
    dataZoom: [{ type: 'inside', yAxisIndex: 0, filterMode: 'none' }],
    series: [
      {
        name: tr('Nội bộ', '社内'),
        type: 'line',
        data: ourValues.map((v, i) => [i + 1, v]),
        symbol: 'rect',
        symbolSize: 9,
        lineStyle: { color: OURS_COLOR, width: 1.5 },
        itemStyle: { color: OURS_COLOR },
        markLine: {
          symbol: 'none',
          silent: true,
          data: [
            ...(item.usl != null ? [line(item.usl, 'USL', CHART_COLORS.danger, 'solid', 1.5)] : []),
            ...(item.lsl != null ? [line(item.lsl, 'LSL', CHART_COLORS.danger, 'solid', 1.5)] : []),
            ...(item.nominal != null && item.lsl != null && item.usl != null ? [line(item.nominal, tr('Danh nghĩa', '基準'), CHART_COLORS.muted, 'dashed', 1, 'insideEndBottom')] : []),
            ...(ours ? [line(ours.mean, tr('TB nội bộ', '社内平均'), OURS_COLOR, 'dotted', 1, 'insideEndTop')] : []),
          ],
        },
      },
      {
        name: tr('NCC', '仕入先'),
        type: 'line',
        data: nccValues.map((v, i) => [i + 1, v]),
        symbol: 'circle',
        symbolSize: 8,
        lineStyle: { color: NCC_COLOR, width: 1.5 },
        itemStyle: { color: NCC_COLOR },
        markLine: { symbol: 'none', silent: true, data: ncc ? [line(ncc.mean, tr('TB NCC', '仕入先平均'), NCC_COLOR, 'dotted', 1, 'insideEndTop')] : [] },
      },
    ],
  };

  const Side = ({ label, color, st, count }: { label: string; color: string; st: typeof ncc; count: number }) => (
    <div className="card" style={{ marginBottom: 0, padding: '10px 14px', borderColor: color }}>
      <div className="section-label" style={{ color }}>{label}</div>
      {count < MIN_N ? (
        <div className="hint mt-1">{tr(`Chỉ có ${count} số — chưa đủ để so`, `${count} 件のみ — 比較不可`)}</div>
      ) : (
        <div className="numeric text-sm mt-1" style={{ lineHeight: 1.7 }}>
          n {st!.n} · X̄ {fmtNum(st!.mean, d)}<br />
          σ {fmtNum(st!.sd, d)} · Cpk <span className={st!.cpk != null && st!.cpk < 1.33 ? 'val-warn' : ''}>{fmtNum(st!.cpk, 2)}</span><br />
          min {fmtNum(st!.min, d)} · max {fmtNum(st!.max, d)}
        </div>
      )}
    </div>
  );

  return (
    <div className="mt-4">
      <div className="flex items-center gap-3 mb-2 flex-wrap">
        <span className="section-label">{tr('Biểu đồ so theo mẫu', 'サンプル別比較')}</span>
        <b style={{ fontSize: 14 }}>#{item.no} {item.name}</b>
        <span className="hint numeric">{item.spec}</span>
        <button type="button" className="btn btn-ghost ml-auto" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setZoomKey((k) => k + 1)}>{tr('Đặt lại', 'リセット')}</button>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_240px] gap-4">
        <div key={zoomKey} style={{ minWidth: 0 }}>
          <EChart option={option} height={320} />
        </div>
        <div className="flex flex-col gap-3">
          <Side label={tr('NCC báo', '仕入先報告')} color={NCC_COLOR} st={ncc} count={nccValues.length} />
          <Side label={tr('Nội bộ đo', '社内測定')} color={OURS_COLOR} st={ours} count={ourValues.length} />
          <div className="card" style={{ marginBottom: 0, padding: '10px 14px' }}>
            <div className="section-label">{tr('Lệch TB / dung sai', '平均差 / 公差')}</div>
            <div className={`numeric text-xl font-bold mt-1 ${diffPct != null && Math.abs(diffPct) > 10 ? 'glow-red' : 'glow-green'}`}>
              {!enough || diffPct == null ? '—' : `${diffPct > 0 ? '+' : ''}${diffPct.toFixed(1)}%`}
            </div>
            <div className="hint">{tr('Đỏ khi lệch quá 10% dung sai', '公差の10%超で赤')}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
