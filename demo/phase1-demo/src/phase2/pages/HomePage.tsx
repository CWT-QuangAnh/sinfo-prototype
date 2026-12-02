// Trang chủ Phase 2 — theo màn Trang chủ c-QMS, giao diện Phase 1.
//   Tab Dashboard: số liệu theo kỳ (tuần / tháng / khoảng ngày) và loại kiểm tra, chia "Theo phiếu" và "Theo hạng mục".
//   Tab Theo dõi phiếu: phiếu đang mở theo vai trò + phiếu chờ Leader / Manager duyệt.
// Operator vào thẳng Theo dõi phiếu; vai trò khác vào Dashboard.

import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import type { EChartsOption } from 'echarts';
import EChart from '@/components/charts/EChart';
import { AXIS_LABEL_SM, AXIS_STYLE, CHART_COLORS, TOOLTIP_BASE } from '@/components/charts/echartsTheme';
import ModalShell from '@/components/common/ModalShell';
import { useAuthStore } from '@/store/auth';
import P2Shell from '../components/P2Shell';
import { StatusChip, TypeChip, fmtDate, fmtDateTime } from '../components/bits';
import { productForSheet } from '../data/catalog';
import { fmtNum, sheetVerdicts } from '../logic';
import {
  RULE_LABEL,
  breakdown,
  cpkRating,
  itemRowsOf,
  ngSeries,
  ngStat,
  ngTarget,
  periodOf,
  previousPeriod,
  recordsOf,
  scanAlerts,
  shiftPeriod,
  sourceShare,
  type CpkRating,
  type ItemRow,
  type Period,
} from '../dashboard';
import { displayName, isLead, roleOf, useP2 } from '../store';
import { useTr, type Tr } from '../i18n';
import type { InspType, P2Sheet } from '../types';

type Tab = 'overview' | 'tracking';
const MAX_LIST = 5;
const TOP_NG = 6;
const pct = (v: number | null, d = 2) => (v == null ? '—' : `${v.toFixed(d)}%`);

// Giữ tab / kỳ khi rời màn (F5 hoặc đổi tài khoản → về mặc định), như c-QMS.
let saved: { user: string; tab: Tab; period: Period; type: InspType | '' } | null = null;

export default function HomePage() {
  const tr = useTr();
  const user = useAuthStore((s) => s.user);
  const role = roleOf(user);
  const sheets = useP2((s) => s.sheets);
  const keep = saved && saved.user === user?.username ? saved : null;
  // Tab mặc định theo vai trò (user có thể nạp sau lần render đầu) → chỉ chốt khi người dùng bấm tab.
  const [tabState, setTabState] = useState<Tab | null>(keep?.tab ?? null);
  const tab: Tab = tabState ?? (role === 'operator' ? 'tracking' : 'overview');
  const [period, setPeriodState] = useState<Period>(keep?.period ?? periodOf('month', dayjs()));
  const [type, setTypeState] = useState<InspType | ''>(keep?.type ?? '');
  const remember = (p: Partial<{ tab: Tab; period: Period; type: InspType | '' }>) => {
    saved = { user: user?.username ?? '', tab, period, type, ...p };
  };
  const setTab = (t: Tab) => { setTabState(t); remember({ tab: t }); };
  const setPeriod = (p: Period) => { setPeriodState(p); remember({ period: p }); };
  const setType = (t: InspType | '') => { setTypeState(t); remember({ type: t }); };

  const open = openTasks(sheets, user?.username ?? '', role);
  const pending = pendingApprovals(sheets, user?.username ?? '', role);

  return (
    <P2Shell current={tr('Trang chủ', 'ホーム')}>
      <div className="flex gap-2 mb-4">
        <button type="button" className={`tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>{tr('Dashboard', 'ダッシュボード')}</button>
        <button type="button" className={`tab ${tab === 'tracking' ? 'active' : ''}`} onClick={() => setTab('tracking')}>
          {tr('Theo dõi phiếu', '検査票の追跡')}
          {open.length + pending.length > 0 && <span className="chip chip-red ml-2">{open.length + pending.length}</span>}
        </button>
      </div>
      {tab === 'overview' ? (
        <Overview period={period} setPeriod={setPeriod} type={type} setType={setType} sheets={sheets} showItems={role !== 'operator'} />
      ) : (
        <Tracking open={open} pending={pending} role={role} />
      )}
    </P2Shell>
  );
}

// ─── Thanh kỳ xem ────────────────────────────────────────────────────────────

function PeriodBar({ period, setPeriod, type, setType }: { period: Period; setPeriod: (p: Period) => void; type: InspType | ''; setType: (t: InspType | '') => void }) {
  const tr = useTr();
  const today = dayjs();
  const label = period.mode === 'month' ? tr(`Tháng ${period.from.format('M/YYYY')}`, `${period.from.format('YYYY年M月')}`) : `${period.from.format('DD/MM')} – ${period.to.format('DD/MM/YYYY')}`;
  return (
    <div className="panel p-3 mb-4 flex items-center gap-3 flex-wrap" style={{ position: 'sticky', top: 74, zIndex: 20 }}>
      <select className="select" style={{ width: 170 }} value={type} onChange={(e) => setType(e.target.value as InspType | '')}>
        <option value="">{tr('Mọi loại kiểm tra', '全検査種別')}</option>
        <option value="IQC">IQC</option>
        <option value="IPQC">IPQC</option>
        <option value="OQC">OQC</option>
      </select>
      <div className="flex gap-1">
        {(['week', 'month', 'custom'] as const).map((m) => (
          <button
            key={m}
            type="button"
            className={`tab ${period.mode === m ? 'active' : ''}`}
            style={{ padding: '6px 12px', fontSize: 13 }}
            onClick={() => setPeriod(m === 'custom' ? { mode: 'custom', from: period.from, to: period.to } : periodOf(m, today))}
          >
            {m === 'week' ? tr('Tuần', '週') : m === 'month' ? tr('Tháng', '月') : tr('Khoảng ngày', '期間指定')}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className="btn btn-ghost" style={{ padding: '6px 10px' }} onClick={() => setPeriod(shiftPeriod(period, -1))}>‹</button>
        {period.mode === 'custom' ? (
          <>
            <input type="date" className="input" style={{ width: 150 }} value={period.from.format('YYYY-MM-DD')} onChange={(e) => e.target.value && setPeriod({ ...period, from: dayjs(e.target.value) })} />
            <span className="muted">→</span>
            <input type="date" className="input" style={{ width: 150 }} value={period.to.format('YYYY-MM-DD')} onChange={(e) => e.target.value && setPeriod({ ...period, to: dayjs(e.target.value) })} />
          </>
        ) : (
          <span className="numeric" style={{ minWidth: 170, textAlign: 'center', fontWeight: 600 }}>{label}</span>
        )}
        <button type="button" className="btn btn-ghost" style={{ padding: '6px 10px' }} onClick={() => setPeriod(shiftPeriod(period, 1))}>›</button>
        {period.mode !== 'custom' && (
          <button type="button" className="btn btn-ghost" style={{ padding: '6px 10px' }} onClick={() => setPeriod(periodOf(period.mode as 'week' | 'month', today))}>{tr('Hiện tại', '今期')}</button>
        )}
      </div>
    </div>
  );
}

// ─── Khối dùng chung ─────────────────────────────────────────────────────────

function Card({ title, sub, right, children }: { title: string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="panel p-4" style={{ minWidth: 0 }}>
      <div className="flex items-start gap-2 mb-2">
        <div>
          <div className="section-label">{title}</div>
          {sub && <div className="hint">{sub}</div>}
        </div>
        <div className="ml-auto">{right}</div>
      </div>
      {children}
    </div>
  );
}

function Kpi({ label, value, tone, sub, footer, onClick, title }: { label: string; value: ReactNode; tone?: string; sub?: ReactNode; footer?: ReactNode; onClick?: () => void; title?: string }) {
  const body = (
    <>
      <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{label}</div>
      <div className="flex items-baseline gap-2 mt-1">
        <div className={`numeric text-3xl font-bold ${tone ?? ''}`}>{value}</div>
        {sub}
      </div>
      {footer && <div className="mt-3">{footer}</div>}
    </>
  );
  return onClick ? (
    <button type="button" className="stat-card stat-card-link p-4 text-left w-full" onClick={onClick} title={title}>{body}</button>
  ) : (
    <div className="stat-card p-4">{body}</div>
  );
}

function SegmentBar({ parts }: { parts: { key: string; value: number; color: string; label: string }[] }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <div>
      <div className="flex" style={{ height: 8, borderRadius: 4, overflow: 'hidden', background: 'rgba(148,163,184,0.15)' }}>
        {total > 0 && parts.map((p) => (p.value ? <div key={p.key} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${p.value}`} /> : null))}
      </div>
      <div className="flex gap-3 flex-wrap mt-2" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
        {parts.map((p) => (
          <span key={p.key} className="inline-flex items-center gap-1">
            <i style={{ width: 8, height: 8, borderRadius: 2, background: p.color, display: 'inline-block' }} />
            {p.label} <b className="numeric" style={{ color: 'var(--text)' }}>{p.value.toLocaleString()}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

function barOption(data: { key: string; rate: number; total: number; ng: number }[], target: number, tr: Tr): EChartsOption {
  return {
    grid: { left: 44, right: 12, top: 18, bottom: 46 },
    tooltip: {
      ...TOOLTIP_BASE,
      trigger: 'axis',
      formatter: (ps: unknown) => {
        const p = (ps as { dataIndex: number }[])[0];
        const d = data[p.dataIndex];
        return `<b>${d.key}</b><br/>${tr('Hoàn thành', '完了')}: ${d.total}<br/>NG: ${d.ng}<br/>${tr('Tỉ lệ NG', 'NG率')}: ${d.rate.toFixed(2)}%`;
      },
    },
    xAxis: { type: 'category', data: data.map((d) => d.key), axisLabel: { ...AXIS_LABEL_SM, rotate: data.length > 5 ? 35 : 0, interval: 0 }, axisLine: AXIS_STYLE.axisLine },
    yAxis: { type: 'value', min: 0, max: (v: { max: number }) => Math.ceil(Math.max(v.max, target * 2, 0.5) * 2) / 2, axisLabel: { ...AXIS_LABEL_SM, formatter: '{value}%' }, splitLine: AXIS_STYLE.splitLine },
    series: [{
      type: 'bar',
      barMaxWidth: 26,
      data: data.map((d) => ({ value: Number(d.rate.toFixed(3)), itemStyle: { color: d.rate > target ? CHART_COLORS.danger : CHART_COLORS.accent } })),
      markLine: target > 0 ? { symbol: 'none', silent: true, data: [{ yAxis: target, lineStyle: { color: CHART_COLORS.warn, type: 'dashed' }, label: { formatter: `${tr('Mục tiêu', '目標')} ${target}%`, color: CHART_COLORS.warn, fontSize: 10, position: 'insideEndTop' } }] } : undefined,
    }],
  };
}

const CPK_COLOR: Record<CpkRating, string> = { excellent: '#16a34a', capable: '#4ade80', improve: '#FB923C', incapable: '#EF4444' };
const CPK_LABEL: Record<CpkRating, [string, string]> = {
  excellent: ['≥ 1.67', '≥ 1.67'],
  capable: ['1.33–1.67', '1.33–1.67'],
  improve: ['1.00–1.33', '1.00–1.33'],
  incapable: ['< 1.00', '< 1.00'],
};

// ─── Tab Dashboard ───────────────────────────────────────────────────────────

function Overview({ period, setPeriod, type, setType, sheets, showItems }: { period: Period; setPeriod: (p: Period) => void; type: InspType | ''; setType: (t: InspType | '') => void; sheets: P2Sheet[]; showItems: boolean }) {
  const tr = useTr();
  const navigate = useNavigate();
  const today = dayjs().startOf('day');
  const [itemList, setItemList] = useState<{ title: string; rows: ItemRow[] } | null>(null);

  const records = useMemo(() => recordsOf(period.from, period.to, sheets, type), [period, sheets, type]);
  const prev = useMemo(() => recordsOf(previousPeriod(period).from, previousPeriod(period).to, sheets, type), [period, sheets, type]);
  const target = ngTarget(type);
  const count = { done: records.filter((r) => r.status === 'done').length, measuring: records.filter((r) => r.status === 'measuring').length, waiting: records.filter((r) => r.status === 'waiting').length };
  const ng = ngStat(records);
  const ngPrev = ngStat(prev);
  const delta = ng.rate != null && ngPrev.rate != null ? ng.rate - ngPrev.rate : null;
  const inPeriodToday = !today.isBefore(period.from) && !today.isAfter(period.to);
  const todayRecs = records.filter((r) => r.date === today.format('YYYY-MM-DD'));
  const todayNg = ngStat(todayRecs);
  const todayOpenNg = todayRecs.filter((r) => r.status !== 'done' && r.ngCells > 0).length;

  const series = ngSeries(records, period);
  const ngList = records.filter((r) => r.ng || r.ngCells > 0).sort((a, b) => b.at.localeCompare(a.at));

  const groupLabel = type === 'IQC' ? tr('NCC', '仕入先') : type === 'OQC' ? tr('line', 'ライン') : type === 'IPQC' ? tr('máy', '設備') : tr('loại kiểm tra', '検査種別');
  const byGroup = breakdown(records, (r) => (type ? r.group : r.type)).sort((a, b) => a.key.localeCompare(b.key));
  const byShift = breakdown(records, (r) => r.shift).sort((a, b) => a.key.localeCompare(b.key));
  const byProduct = breakdown(records, (r) => r.product.code.split(' · ')[0]).sort((a, b) => b.rate - a.rate || b.total - a.total).slice(0, 10);

  // Theo hạng mục: Cpk / NG theo kỳ; cảnh báo SPC = 30 ngày tới hôm nay, vi phạm kết thúc trong 7 ngày cuối.
  const rows = useMemo(() => (showItems ? itemRowsOf(records) : []), [records, showItems]);
  const alertRows = useMemo(() => (showItems ? itemRowsOf(recordsOf(today.subtract(29, 'day'), today, sheets, type)) : []), [sheets, type, showItems, today.valueOf()]); // eslint-disable-line react-hooks/exhaustive-deps
  const alerts = useMemo(() => scanAlerts(alertRows, today), [alertRows]); // eslint-disable-line react-hooks/exhaustive-deps
  const rated = rows.map((r) => ({ r, rating: cpkRating(r.cpk) }));
  const cpkCount = Object.fromEntries((['excellent', 'capable', 'improve', 'incapable'] as CpkRating[]).map((k) => [k, rated.filter((x) => x.rating === k).length])) as Record<CpkRating, number>;
  const lowRows = rated.filter((x) => x.rating === 'improve' || x.rating === 'incapable').map((x) => x.r).sort((a, b) => (a.cpk ?? 0) - (b.cpk ?? 0));
  const ngRows = rows.filter((r) => r.ngCells > 0).sort((a, b) => b.ngCells - a.ngCells);
  const share = useMemo(() => sourceShare(records, rows, sheets), [records, rows, sheets]);
  const spcLink = (r: ItemRow) => `/p2/spc?type=${r.product.type}&p=${r.product.id}&i=${r.item.key}&n=100`;

  const trendOpt: EChartsOption = {
    grid: { left: 48, right: 16, top: 20, bottom: 30 },
    tooltip: {
      ...TOOLTIP_BASE,
      formatter: (ps: unknown) => {
        const p = series.points[(ps as { dataIndex: number }[])[0].dataIndex];
        return `<b>${series.weekly ? `${p.from.format('DD/MM')}–${p.to.format('DD/MM')}` : p.from.format('DD/MM/YYYY')}</b><br/>${tr('Hoàn thành', '完了')}: ${p.total}<br/>NG: ${p.ng}<br/>${tr('Tỉ lệ NG', 'NG率')}: ${p.rate == null ? '—' : p.rate.toFixed(2) + '%'}`;
      },
    },
    xAxis: { type: 'category', data: series.points.map((p) => p.from.format('DD/MM')), axisLabel: AXIS_LABEL_SM, axisLine: AXIS_STYLE.axisLine },
    yAxis: { type: 'value', min: 0, max: (v: { max: number }) => Math.ceil(Math.max(v.max, target * 2, 0.5) * 2) / 2, axisLabel: { ...AXIS_LABEL_SM, formatter: '{value}%' }, splitLine: AXIS_STYLE.splitLine },
    series: [{
      type: 'line',
      connectNulls: false,
      data: series.points.map((p) => (p.rate == null ? null : Number(p.rate.toFixed(3)))),
      symbolSize: 6,
      lineStyle: { color: CHART_COLORS.accent, width: 2 },
      itemStyle: { color: CHART_COLORS.accent },
      areaStyle: { color: 'rgba(56,189,248,0.08)' },
      markLine: target > 0 ? { symbol: 'none', silent: true, data: [{ yAxis: target, lineStyle: { color: CHART_COLORS.warn, type: 'dashed' }, label: { formatter: `${tr('Mục tiêu', '目標')} ${target}%`, color: CHART_COLORS.warn, fontSize: 10, position: 'insideEndTop' } }] } : undefined,
    }],
  };

  const topNgOpt: EChartsOption = {
    grid: { left: 40, right: 12, top: 18, bottom: 70 },
    tooltip: { ...TOOLTIP_BASE, formatter: (ps: unknown) => { const r = ngRows[(ps as { dataIndex: number }[])[0].dataIndex]; return `<b>${r.product.code} #${r.item.no}</b> · ${r.item.name}<br/>${tr('Ô NG', 'NG セル')}: ${r.ngCells} / ${r.n}`; } },
    xAxis: { type: 'category', data: ngRows.slice(0, TOP_NG).map((r) => `${r.product.code.split(' · ')[0]} #${r.item.no}`), axisLabel: { ...AXIS_LABEL_SM, rotate: 30, interval: 0 }, axisLine: AXIS_STYLE.axisLine },
    yAxis: { type: 'value', minInterval: 1, axisLabel: AXIS_LABEL_SM, splitLine: AXIS_STYLE.splitLine },
    series: [{ type: 'bar', barMaxWidth: 30, data: ngRows.slice(0, TOP_NG).map((r) => r.ngCells), itemStyle: { color: CHART_COLORS.danger } }],
  };

  return (
    <>
      <PeriodBar period={period} setPeriod={setPeriod} type={type} setType={setType} />

      <h2 className="section-label mb-2">{tr('Theo phiếu', '検査票別')}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <Kpi
          label={tr('Phiếu trong kỳ', '期間内の検査票')}
          value={records.length.toLocaleString()}
          sub={<span className="hint">{tr('phiếu / lô', '件')}</span>}
          footer={
            <SegmentBar
              parts={[
                { key: 'done', value: count.done, color: CHART_COLORS.success, label: tr('Hoàn thành', '完了') },
                { key: 'measuring', value: count.measuring, color: CHART_COLORS.accent, label: tr('Đang đo', '測定中') },
                { key: 'waiting', value: count.waiting, color: CHART_COLORS.warn, label: tr('Chờ đo', '測定待ち') },
              ]}
            />
          }
        />
        <Kpi
          label={tr('Tỉ lệ NG', 'NG 率')}
          value={pct(ng.rate)}
          tone={ng.rate != null && ng.rate > target ? 'glow-red' : 'glow-green'}
          sub={delta != null && (
            <span className="numeric" style={{ fontSize: 13, fontWeight: 700, color: delta > 0 ? 'var(--danger)' : delta < 0 ? 'var(--success)' : 'var(--muted)' }}>
              {delta > 0 ? '▲' : delta < 0 ? '▼' : '•'} {delta > 0 ? '+' : ''}{delta.toFixed(2)} {tr('điểm', 'pt')}
            </span>
          )}
          footer={
            <div className="hint">
              {tr(`${ng.ng} phiếu NG / ${ng.total} hoàn thành · kỳ trước ${pct(ngPrev.rate)} · mục tiêu ≤ ${target}% (Cài đặt Dashboard)`, `NG ${ng.ng} / 完了 ${ng.total} · 前期 ${pct(ngPrev.rate)} · 目標 ≤ ${target}% (Dashboard 設定)`)}
              {inPeriodToday && (
                <div className="mt-1">
                  {todayNg.rate != null ? tr(`Hôm nay ${pct(todayNg.rate)} (${todayNg.ng}/${todayNg.total})`, `本日 ${pct(todayNg.rate)} (${todayNg.ng}/${todayNg.total})`) : tr('Hôm nay chưa có phiếu hoàn thành', '本日の完了なし')}
                  {todayOpenNg > 0 && <span style={{ color: 'var(--danger)', fontWeight: 600 }}> · {tr(`${todayOpenNg} phiếu NG đang đo`, `測定中 NG ${todayOpenNg} 件`)}</span>}
                </div>
              )}
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[7fr_5fr] gap-4 mb-4">
        <Card title={tr('Xu hướng tỉ lệ NG', 'NG 率の推移')} sub={series.weekly ? tr('Theo tuần', '週別') : tr('Theo ngày', '日別')}>
          <EChart option={trendOpt} height={240} />
        </Card>
        <Card
          title={tr('Phiếu có NG trong kỳ', '期間内の NG 検査票')}
          sub={tr(`${ngList.length} phiếu`, `${ngList.length} 件`)}
          right={<Link to="/p2/sheets" className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12 }}>{tr('Xem tất cả →', 'すべて →')}</Link>}
        >
          {ngList.length === 0 ? (
            <div className="empty-state" style={{ padding: '30px 0' }}>{tr('Không có phiếu NG trong kỳ', '期間内の NG なし')}</div>
          ) : (
            <div className="flex flex-col gap-2">
              {ngList.slice(0, MAX_LIST).map((r) => (
                <Link key={r.key} to={r.link} className="flex items-center gap-3" style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(239,68,68,0.07)', textDecoration: 'none', color: 'var(--text)' }}>
                  <div style={{ minWidth: 150 }}>
                    <div className="numeric" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)' }}>{r.code}</div>
                    <div className="hint">{fmtDate(r.date)} · {r.phase2 ? 'CWT-CQMS' : 'Dashboard'}</div>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><TypeChip type={r.type} /> {r.product.code} · {r.lotNo}</div>
                    {r.ngItems.length > 0 && <div className="hint" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.ngItems.join(', ')}</div>}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ color: 'var(--danger)', fontWeight: 800, fontSize: 13 }}>{r.ngCells} {tr('ô NG', 'NG')}</div>
                    {r.status !== 'done' && <div className="hint" style={{ color: 'var(--accent)' }}>{tr('Đang đo', '測定中')}</div>}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
        <Card title={tr(`Tỉ lệ NG theo ${groupLabel}`, `${groupLabel}別 NG 率`)}><EChart option={barOption(byGroup, target, tr)} height={220} /></Card>
        <Card title={tr('Tỉ lệ NG theo ca', '直別 NG 率')} sub={tr('Chỉ IPQC ghi ca', '直の記録は IPQC のみ')}>
          {byShift.length ? <EChart option={barOption(byShift, target, tr)} height={220} /> : <div className="empty-state" style={{ padding: '60px 0' }}>{tr('Loại kiểm tra này không ghi ca', 'この種別は直の記録なし')}</div>}
        </Card>
        <Card title={tr('Tỉ lệ NG theo mã hàng', '品番別 NG 率')} sub={tr('10 mã cao nhất', '上位 10 品番')}><EChart option={barOption(byProduct, target, tr)} height={220} /></Card>
      </div>

      {showItems && (
        <>
          <h2 className="section-label mb-2">{tr('Theo hạng mục', '項目別')}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
            <Kpi label={tr('Cảnh báo SPC (7 ngày)', 'SPC 警告 (7日)')} value={alerts.length} tone={alerts.length ? 'glow-yellow' : 'glow-green'} sub={<span className="hint">{tr('hạng mục', '項目')}</span>} footer={<div className="hint">{tr('Ngoài giới hạn · 8 lô cùng phía · 6 lô tăng/giảm', '管理限界外 · 8連続片側 · 6連続上昇/下降')}</div>} />
            <Kpi
              label={tr('Hạng mục Cpk thấp', '低 Cpk 項目')}
              value={lowRows.length}
              tone={lowRows.length ? 'glow-red' : 'glow-green'}
              sub={<span className="hint">{tr('Cpk < 1.33', 'Cpk < 1.33')}</span>}
              onClick={() => setItemList({ title: tr('Hạng mục Cpk < 1.33 trong kỳ', '期間内 Cpk < 1.33 の項目'), rows: lowRows })}
              footer={<SegmentBar parts={(['excellent', 'capable', 'improve', 'incapable'] as CpkRating[]).map((k) => ({ key: k, value: cpkCount[k], color: CPK_COLOR[k], label: tr(...CPK_LABEL[k]) }))} />}
            />
            <Kpi label={tr('Hạng mục có NG', 'NG 発生項目')} value={ngRows.length} tone={ngRows.length ? 'glow-red' : 'glow-green'} sub={<span className="hint">{tr('hạng mục', '項目')}</span>} onClick={() => setItemList({ title: tr('Hạng mục có giá trị NG trong kỳ', '期間内に NG 値がある項目'), rows: ngRows })} />
            <Kpi
              label={tr('Tỉ lệ đo tự động', '自動測定率')}
              value={pct(share.autoPct, 1)}
              tone="glow-cyan"
              sub={<span className="hint">{tr('trong kỳ', '期間内')}</span>}
              footer={
                <SegmentBar
                  parts={[
                    { key: 'device', value: share.device, color: CHART_COLORS.accent, label: tr('Thiết bị (CWT-CQMS)', '機器 (CWT-CQMS)') },
                    { key: 'manual', value: share.manual, color: CHART_COLORS.muted, label: tr('Nhập tay', '手入力') },
                    { key: 'excel', value: share.excel, color: '#A78BFA', label: tr('Qua Excel (Dashboard)', 'Excel 経由 (Dashboard)') },
                  ]}
                />
              }
            />
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-[5fr_7fr] gap-4">
            <Card title={tr('Cảnh báo SPC', 'SPC 警告')} sub={tr('30 ngày gần nhất, vi phạm kết thúc trong 7 ngày cuối', '直近30日、7日以内に終わった違反')} right={alerts.length > 0 && <span className="chip chip-yellow">{alerts.length}</span>}>
              {alerts.length === 0 ? (
                <div className="empty-state" style={{ padding: '30px 0' }}>{tr('Không có cảnh báo', '警告なし')}</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {alerts.slice(0, MAX_LIST).map((a) => (
                    <button key={`${a.row.product.id}|${a.row.item.key}`} type="button" onClick={() => navigate(spcLink(a.row))} className="flex items-center gap-3 text-left" style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(251,146,60,0.08)', border: 'none', color: 'var(--text)', cursor: 'pointer' }}>
                      <span style={{ color: 'var(--warn)', fontSize: 18 }}>⚠</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.row.product.code} · #{a.row.item.no} {a.row.item.name}</div>
                        <div className="hint">{tr(...RULE_LABEL[a.rule])} · {tr(`${a.lots.length} lô`, `${a.lots.length} ロット`)} · {fmtDate(a.lastAt)}</div>
                      </div>
                      <span style={{ color: 'var(--warn)' }}>→</span>
                    </button>
                  ))}
                  {alerts.length > MAX_LIST && <div className="hint">{tr(`+ ${alerts.length - MAX_LIST} hạng mục khác`, `他 ${alerts.length - MAX_LIST} 項目`)}</div>}
                </div>
              )}
            </Card>
            <Card title={tr('Hạng mục nhiều NG nhất', 'NG 上位項目')} sub={tr(`${TOP_NG} hạng mục nhiều ô NG nhất trong kỳ`, `期間内 NG セル上位 ${TOP_NG} 項目`)}>
              {ngRows.length === 0 ? <div className="empty-state" style={{ padding: '60px 0' }}>{tr('Không có ô NG trong kỳ', '期間内の NG なし')}</div> : <EChart option={topNgOpt} height={240} />}
            </Card>
          </div>
        </>
      )}

      {itemList && (
        <ModalShell onClose={() => setItemList(null)} labelledBy="p2-items-title" maxWidth={820}>
          <div className="flex items-center justify-between mb-3">
            <h2 id="p2-items-title" className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>{itemList.title}</h2>
            <button type="button" className="btn btn-ghost" onClick={() => setItemList(null)}>{tr('Đóng', '閉じる')}</button>
          </div>
          {itemList.rows.length === 0 ? <div className="empty-state">{tr('Không có hạng mục', '該当なし')}</div> : (
            <table className="data-table">
              <thead><tr><th>{tr('Mã hàng', '品番')}</th><th>{tr('Hạng mục', '項目')}</th><th className="num">n</th><th className="num">Cpk</th><th className="num">{tr('Ô NG', 'NG')}</th></tr></thead>
              <tbody>
                {itemList.rows.slice(0, 50).map((r) => (
                  <tr key={`${r.product.id}|${r.item.key}`} style={{ cursor: 'pointer' }} onClick={() => navigate(spcLink(r))}>
                    <td><TypeChip type={r.product.type} /> <span className="numeric">{r.product.code}</span></td>
                    <td>#{r.item.no} {r.item.name} <span className="hint numeric">{r.item.spec}</span></td>
                    <td className="num numeric">{r.n}</td>
                    <td className={`num numeric ${r.cpk != null && r.cpk < 1.33 ? 'val-warn' : ''}`}>{fmtNum(r.cpk, 2)}</td>
                    <td className={`num numeric ${r.ngCells ? 'val-out' : ''}`}>{r.ngCells}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </ModalShell>
      )}
    </>
  );
}

// ─── Tab Theo dõi phiếu ──────────────────────────────────────────────────────

/** Phiếu đang mở theo vai trò: Operator = phiếu mình đo · Leader = phiếu mình giao / mình đo · Manager / Admin = mọi phiếu mở. */
function openTasks(sheets: P2Sheet[], me: string, role: ReturnType<typeof roleOf>) {
  const open = sheets.filter((s) => s.status === 'waiting' || s.status === 'measuring');
  if (role === 'operator') return open.filter((s) => s.assignee === me);
  if (role === 'leader') return open.filter((s) => s.createdBy === me || s.assignee === me);
  if (role === 'viewer') return [];
  return open;
}

/** Phiếu chờ duyệt: Operator chỉ thấy phiếu mình đo. */
function pendingApprovals(sheets: P2Sheet[], me: string, role: ReturnType<typeof roleOf>) {
  const p = sheets.filter((s) => s.status === 'leader' || s.status === 'manager');
  return role === 'operator' ? p.filter((s) => s.assignee === me) : p;
}

function Tracking({ open, pending, role }: { open: P2Sheet[]; pending: P2Sheet[]; role: ReturnType<typeof roleOf> }) {
  const tr = useTr();
  const canApprove = (s: P2Sheet) => role === 'admin' || (s.status === 'leader' && role === 'leader') || (s.status === 'manager' && role === 'manager');
  const SheetCard = ({ s, approval }: { s: P2Sheet; approval?: boolean }) => {
    const p = productForSheet(s);
    const v = sheetVerdicts(p, s);
    const since = approval ? [...s.approvals].reverse().find((a) => a.action !== 'return')?.at ?? s.completedAt : s.createdAt;
    return (
      <Link to={`/p2/sheets/${s.id}`} className="p2-tile" style={{ padding: '12px 14px' }}>
        <div className="flex items-center gap-2 flex-wrap">
          <TypeChip type={p.type} />
          <span className="numeric" style={{ fontSize: 13, fontWeight: 600 }}>{s.code}</span>
          <StatusChip sheet={s} />
          {v.ngItems.length > 0 && <span className="chip chip-red">NG {v.ngItems.length}</span>}
          {approval && canApprove(s) && <span className="chip chip-cyan ml-auto">{tr('Bạn duyệt', 'あなたが承認')}</span>}
        </div>
        <div className="tile-desc">{p.code} · {p.name} · {tr('lô', 'ロット')} {s.lotNo}</div>
        {!approval && (
          <div className="flex items-center gap-2 mt-1">
            <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'rgba(148,163,184,0.15)', overflow: 'hidden' }}>
              <div style={{ width: `${(v.filled / Math.max(1, v.total)) * 100}%`, height: '100%', background: 'var(--accent)' }} />
            </div>
            <span className="hint numeric">{v.filled}/{v.total}</span>
          </div>
        )}
        <div className="hint">{tr('Người đo', '測定者')}: {displayName(s.assignee)} · {approval ? tr('chờ từ', '待ち開始') : tr('tạo lúc', '作成')} {fmtDateTime(since)}</div>
      </Link>
    );
  };
  const scopeText = role === 'operator' ? tr('Phiếu được giao cho bạn', 'あなたの担当') : role === 'leader' ? tr('Phiếu bạn giao hoặc bạn đo', 'あなたが割当・担当した検査票') : tr('Mọi phiếu đang mở', '全ての未完了検査票');
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <Card title={tr('Phiếu đang mở', '未完了の検査票')} sub={`${scopeText} · ${open.length}`}>
        {open.length === 0 ? <div className="empty-state">{tr('Không có phiếu đang mở', '未完了なし')}</div> : <div className="flex flex-col gap-2">{open.map((s) => <SheetCard key={s.id} s={s} />)}</div>}
      </Card>
      <Card title={tr('Chờ duyệt', '承認待ち')} sub={`${tr('Leader → Manager', 'リーダー → マネージャー')} · ${pending.length}`}>
        {pending.length === 0 ? <div className="empty-state">{tr('Không có phiếu chờ duyệt', '承認待ちなし')}</div> : <div className="flex flex-col gap-2">{pending.map((s) => <SheetCard key={s.id} s={s} approval />)}</div>}
      </Card>
      {!isLead(role) && role !== 'operator' && <p className="hint">{tr('Tài khoản xem không có phiếu để theo dõi.', '閲覧アカウントには追跡対象がありません。')}</p>}
    </div>
  );
}
