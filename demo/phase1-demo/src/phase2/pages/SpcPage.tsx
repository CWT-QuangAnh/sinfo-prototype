import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { EChartsOption } from 'echarts';
import EChart from '@/components/charts/EChart';
import { AXIS_LABEL_SM, AXIS_STYLE, CHART_COLORS, TOOLTIP_BASE } from '@/components/charts/echartsTheme';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import P2Shell from '../components/P2Shell';
import { TypeChip, fmtDate } from '../components/bits';
import { PRODUCTS, productById } from '../data/catalog';
import { fmtNum, statsOf } from '../logic';
import { controlLimits, designMarks, historyOf, type ChartMode } from '../spc';
import { useP2 } from '../store';
import { useTr } from '../i18n';
import NccTrendCard from './NccTrendCard';
import type { InspType } from '../types';

const LIMITS = [25, 50, 100, 200, 400];

export default function SpcPage() {
  const tr = useTr();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sheets = useP2((s) => s.sheets);
  const type = (params.get('type') as InspType) || 'IQC';
  const productId = params.get('p') || PRODUCTS.find((p) => p.type === type)!.id;
  const product = productById(productId) ?? PRODUCTS[0];
  const measureItems = product.items.filter((it) => it.kind === 'measure');
  const item = measureItems.find((it) => it.key === params.get('i')) ?? measureItems[0];
  const limit = Number(params.get('n')) || 50;

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v == null ? next.delete(k) : next.set(k, v)));
    setParams(next, { replace: true });
  };

  const groups = useMemo(() => (item ? historyOf(product, item, sheets, limit) : []), [product, item, sheets, limit]);
  const avgN = groups.length ? groups.reduce((a, g) => a + g.values.length, 0) / groups.length : 0;
  const suggested: ChartMode = avgN > 10 ? 'xs' : 'xr';
  const mode = (params.get('mode') as ChartMode) || suggested;
  const cl = groups.length ? controlLimits(groups, mode) : null;
  const all = groups.flatMap((g) => g.values);
  const st = item ? statsOf(all, item.lsl, item.usl) : null;
  const lotCpk = groups.map((g) => (g.values.length >= 4 ? statsOf(g.values, item!.lsl, item!.usl)?.cpk ?? null : null));
  const marks = designMarks(product, sheets)
    .map((m) => ({ ...m, idx: groups.findIndex((g) => g.date >= m.date) }))
    .filter((m) => m.idx >= 0 && groups[0] && m.date >= groups[0].date);
  const nccIdx = groups.map((g, i) => (g.nccMean != null ? i : -1)).filter((i) => i >= 0);
  const d = item && item.usl != null && item.lsl != null && item.usl - item.lsl < 0.01 ? 5 : 3;

  const xAxis = { type: 'category' as const, data: groups.map((g) => g.label), axisLabel: { ...AXIS_LABEL_SM, rotate: 45, interval: Math.max(0, Math.floor(groups.length / 18)) }, axisLine: AXIS_STYLE.axisLine };
  const yAxis = { type: 'value' as const, scale: true, axisLabel: AXIS_LABEL_SM, splitLine: AXIS_STYLE.splitLine };
  const line = (y: number, name: string, color: string, dashed = true) => ({ yAxis: y, name, lineStyle: { color, type: dashed ? ('dashed' as const) : ('solid' as const) }, label: { formatter: `${name} ${y.toFixed(d)}`, color, fontSize: 10, position: 'insideEndTop' as const } });

  const xbarOpt: EChartsOption | null = cl && item ? {
    grid: { left: 60, right: 110, top: 24, bottom: 70 },
    tooltip: { ...TOOLTIP_BASE, valueFormatter: (v) => (typeof v === 'number' ? v.toFixed(d + 1) : String(v)) },
    legend: { textStyle: { color: CHART_COLORS.muted, fontSize: 11 }, right: 10, top: 0 },
    xAxis,
    yAxis,
    series: [
      {
        name: 'X̄',
        type: 'line',
        data: cl.means.map((m, i) => ({ value: Number(m.toFixed(6)), itemStyle: { color: m > cl.ucl || m < cl.lcl ? CHART_COLORS.danger : groups[i].source === 'p2' ? CHART_COLORS.warn : CHART_COLORS.accent } })),
        symbolSize: 6,
        lineStyle: { color: CHART_COLORS.accent, width: 1.5 },
        markLine: {
          symbol: 'none',
          silent: true,
          data: [
            line(cl.ucl, 'UCL', CHART_COLORS.danger),
            line(cl.xbb, 'CL', CHART_COLORS.success, false),
            line(cl.lcl, 'LCL', CHART_COLORS.danger),
            ...(item.usl != null ? [line(item.usl, 'USL', '#A78BFA')] : []),
            ...(item.lsl != null ? [line(item.lsl, 'LSL', '#A78BFA')] : []),
            ...marks.map((m) => ({ xAxis: m.idx, name: m.label, lineStyle: { color: CHART_COLORS.warn, type: 'solid' as const, width: 2 }, label: { formatter: `${tr('Thay đổi thiết kế', '設計変更')} ${m.label}`, color: CHART_COLORS.warn, fontSize: 10, position: 'insideStartTop' as const } })),
          ],
        },
      },
      ...(nccIdx.length
        ? [{
            name: tr('TB NCC', '仕入先平均'),
            type: 'line' as const,
            data: groups.map((g) => (g.nccMean != null ? Number(g.nccMean.toFixed(6)) : null)),
            connectNulls: true,
            symbol: 'diamond',
            symbolSize: 9,
            lineStyle: { color: CHART_COLORS.warn, type: 'dashed' as const },
            itemStyle: { color: CHART_COLORS.warn },
          }]
        : []),
    ],
  } : null;

  const dispOpt: EChartsOption | null = cl ? {
    grid: { left: 60, right: 110, top: 16, bottom: 30 },
    tooltip: { ...TOOLTIP_BASE, valueFormatter: (v) => (typeof v === 'number' ? v.toFixed(d + 1) : String(v)) },
    xAxis: { ...xAxis, axisLabel: { show: false } },
    yAxis,
    series: [{
      name: mode === 'xr' ? 'R' : 'S',
      type: 'line',
      data: cl.disp.map((v) => Number(v.toFixed(6))),
      symbolSize: 5,
      lineStyle: { color: CHART_COLORS.accent, width: 1.2 },
      itemStyle: { color: CHART_COLORS.accent },
      markLine: { symbol: 'none', silent: true, data: [line(cl.ducl, 'UCL', CHART_COLORS.danger), line(cl.dbar, mode === 'xr' ? 'R̄' : 'S̄', CHART_COLORS.success, false), ...(cl.dlcl > 0 ? [line(cl.dlcl, 'LCL', CHART_COLORS.danger)] : [])] },
    }],
  } : null;

  const cpkOpt: EChartsOption = {
    grid: { left: 50, right: 20, top: 16, bottom: 30 },
    tooltip: { ...TOOLTIP_BASE, valueFormatter: (v) => (typeof v === 'number' ? v.toFixed(2) : String(v)) },
    xAxis: { ...xAxis, axisLabel: { show: false } },
    yAxis: { ...yAxis, scale: false, min: 0 },
    series: [{
      name: 'Cpk',
      type: 'bar',
      data: lotCpk.map((c) => (c == null ? null : { value: Number(c.toFixed(2)), itemStyle: { color: c < 1 ? CHART_COLORS.danger : c < 1.33 ? CHART_COLORS.warn : CHART_COLORS.success } })),
      markLine: { symbol: 'none', silent: true, data: [{ yAxis: 1.33, lineStyle: { color: CHART_COLORS.muted, type: 'dashed' }, label: { formatter: '1.33', color: CHART_COLORS.muted, fontSize: 10 } }] },
    }],
  };

  const lowLots = lotCpk.filter((c) => c != null && c < 1.33).length;
  const productOptions = PRODUCTS.filter((p) => p.type === type && p.items.some((it) => it.kind === 'measure')).map((p) => ({ value: p.id, label: `${p.code} — ${p.name} · ${p.partnerName}${p.real ? ' ★' : ''}` }));

  return (
    <P2Shell current="SPC">
      <div className="panel p-4 mb-4 flex items-center gap-3 flex-wrap">
        <div className="flex gap-1">
          {(['IQC', 'IPQC', 'OQC'] as InspType[]).map((t) => (
            <button key={t} type="button" className={`tab ${type === t ? 'active' : ''}`} style={{ padding: '6px 14px' }} onClick={() => set({ type: t, p: null, i: null, mode: null })}>{t}</button>
          ))}
        </div>
        <div style={{ width: 380 }}>
          <SearchableSelect options={productOptions} value={product.id} onChange={(v) => set({ p: v, i: null, mode: null })} searchPlaceholder={tr('Tìm mã hàng', '品番検索')} />
        </div>
        <select className="select" style={{ width: 300 }} value={item?.key ?? ''} onChange={(e) => set({ i: e.target.value })}>
          {measureItems.map((it) => <option key={it.key} value={it.key}>#{it.no} {it.name} · {it.spec}</option>)}
        </select>
        <select className="select" style={{ width: 130 }} value={limit} onChange={(e) => set({ n: e.target.value })}>
          {LIMITS.map((n) => <option key={n} value={n}>{n} {tr('lô gần nhất', 'ロット')}</option>)}
        </select>
        <div className="flex gap-1 ml-auto">
          {(['xr', 'xs'] as ChartMode[]).map((m) => (
            <button key={m} type="button" className={`tab ${mode === m ? 'active' : ''}`} style={{ padding: '6px 14px' }} onClick={() => set({ mode: m })}>
              {m === 'xr' ? 'X̄-R' : 'X̄-S'}{m === suggested ? ` · ${tr('gợi ý', '推奨')}` : ''}
            </button>
          ))}
        </div>
      </div>

      {!item || groups.length < 2 ? (
        <div className="panel empty-state">{tr('Chưa đủ dữ liệu để vẽ biểu đồ (cần ≥ 2 lô có số đo).', 'データ不足 (2 ロット以上必要)。')}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
            {[
              [tr('Số lô · n', 'ロット数 · n'), `${groups.length} · ${cl!.n}`, ''],
              ['X̄̄', fmtNum(cl!.xbb, d + 1), ''],
              [tr('σ tổng', '全体 σ'), fmtNum(st?.sd, d + 1), ''],
              ['Cp', fmtNum(st?.cp, 2), st?.cp != null && st.cp < 1.33 ? 'glow-yellow' : 'glow-green'],
              ['Cpk', fmtNum(st?.cpk, 2), st?.cpk != null ? (st.cpk < 1 ? 'glow-red' : st.cpk < 1.33 ? 'glow-yellow' : 'glow-green') : ''],
              [tr('Lô Cpk < 1.33', 'Cpk<1.33 ロット'), `${lowLots}/${lotCpk.filter((c) => c != null).length}`, lowLots ? 'glow-yellow' : 'glow-green'],
            ].map(([label, value, tone]) => (
              <div key={label} className="stat-card p-4">
                <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{label}</div>
                <div className={`numeric text-2xl font-bold mt-1 ${tone}`}>{value}</div>
              </div>
            ))}
          </div>

          <div className="panel p-4 mb-4">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <TypeChip type={product.type} />
              <b>{product.code}</b>
              <span className="muted">#{item.no} {item.name} · <span className="numeric">{item.spec}</span></span>
              <span className="hint ml-auto">
                {tr('Xanh = Dashboard · cam = CWT-CQMS · đỏ = ngoài UCL/LCL', '青 = Dashboard · 橙 = CWT-CQMS · 赤 = 管理限界外')}
              </span>
            </div>
            {xbarOpt && <EChart option={xbarOpt} height={300} />}
            <div className="section-label mt-1">{mode === 'xr' ? tr('Biểu đồ R (khoảng biến thiên)', 'R 管理図') : tr('Biểu đồ S (độ lệch chuẩn)', 'S 管理図')}</div>
            {dispOpt && <EChart option={dispOpt} height={170} />}
            <p className="hint mt-1">
              {avgN > 10
                ? tr(`Mỗi lô ~${Math.round(avgN)} mẫu (> 10) → gợi ý X̄-S.`, `1 ロット約 ${Math.round(avgN)} 個 (>10) → X̄-S 推奨。`)
                : tr(`Mỗi lô ~${Math.round(avgN)} mẫu (≤ 10) → gợi ý X̄-R.`, `1 ロット約 ${Math.round(avgN)} 個 (≤10) → X̄-R 推奨。`)}
              {marks.length > 0 && ` ${tr('Vạch cam dọc = thay đổi thiết kế (đặt trước lô đầu tiên sau thay đổi).', '橙の縦線 = 設計変更 (変更後最初のロットの前)。')}`}
              {nccIdx.length > 0 && ` ${tr('Đường thoi cam = trung bình NCC báo (file DIMENSION DATA nhập ở phiếu).', '橙の菱形 = 仕入先報告平均 (検査票で取込)。')}`}
            </p>
          </div>

          <NccTrendCard product={product} item={item} sheets={sheets} />

          <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] gap-4">
            <div className="panel p-4">
              <div className="section-label mb-1">{tr('Năng lực theo lô (Cpk từng lô)', 'ロット別工程能力 (Cpk)')}</div>
              <EChart option={cpkOpt} height={200} />
            </div>
            <div className="panel p-4">
              <div className="section-label mb-2">{tr('Lô gần nhất', '直近ロット')}</div>
              <div style={{ maxHeight: 220, overflow: 'auto' }}>
                <table className="data-table" style={{ marginTop: 0 }}>
                  <thead><tr><th>{tr('Lô', 'ロット')}</th><th>{tr('Ngày', '日付')}</th><th className="num">X̄</th><th className="num">Cpk</th></tr></thead>
                  <tbody>
                    {[...groups].reverse().slice(0, 30).map((g) => {
                      const s = statsOf(g.values, item.lsl, item.usl);
                      return (
                        <tr key={g.key} style={{ cursor: 'pointer' }} onClick={() => navigate(g.link)}>
                          <td><Link to={g.link} className="link numeric" onClick={(e) => e.stopPropagation()}>{g.label}</Link>{g.source === 'p2' && <span className="chip chip-yellow ml-1">CWT-CQMS</span>}</td>
                          <td className="numeric">{fmtDate(g.date)}</td>
                          <td className="num numeric">{fmtNum(s?.mean, d + 1)}</td>
                          <td className={`num numeric ${s?.cpk != null && s.cpk < 1.33 ? 'val-warn' : ''}`}>{fmtNum(s?.cpk, 2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </P2Shell>
  );
}
