// MoldPage — mockup/detail-mold.html 1:1 (data layer only swapped to API).
// DIVERGENCES (decided in plan 2026-06-12-b-mold, all fail-loud):
//  - Stat-card counts come from /dashboard/molds/lifecycle (UNTRACKED molds are excluded from the
//    OK/WARN/EXPIRED buckets — honest-data decision). Since 2026-07-14 UNTRACKED rows are dropped from
//    this screen altogether (customer), so the three sub-tabs reconcile to 'Tất cả' = 'Tổng khuôn'.
//  - The "Khuyến nghị" recommendation card + the "Lịch sử ép" / "Tạo phiếu bảo trì" buttons from the
//    mockup are OMITTED — no backing data/behaviour (mirrors B-CLAIM's no-op omission precedent).
//  - NCC filter options are DERIVED from fetched rows (the mockup's hardcoded supplier list is stale).
//  - Columns labelled "Shot" actually carry PCS values (K = SHOTS × CAV; O = pcs received). The
//    ratio is O/K in PCS terms (customer's formula of record). Labels kept (Rule 11); seam documented.
//  - TWO top-level views (UX 2026-06-19): "Đang sử dụng" (active = /api/molds, mirror of UPDATE MOLD,
//    with the Tất cả/OK/Cảnh báo/Hết hạn status sub-tabs) and "Đã huỷ / Dừng SD" (retired archive =
//    /api/molds/retired). Retired view: status column shows the cancellation reason (status_text) not
//    the usage chip, and the Status filter is dropped (NCC + Search by drawing/part still apply).
import { useMemo, useState } from 'react';
import KpiCard from '@/components/common/KpiCard';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import IqcShell from '@/pages/iqc/IqcShell';
import { useMolds } from '@/api/mold/molds';
import { useRetiredMolds } from '@/api/mold/retired';
import { useMoldLifecycle } from '@/api/mold/summary';
import { useResetWhenOutOfOptions } from '@/hooks/useResetWhenOutOfOptions';
import type { MoldRow, MoldStatus } from '@/api/mold/types';
import MoldModal from './MoldModal';
import { DASH, formatCav, formatRatio, formatRemaining, STATUS_CHIP_CLASS } from './format';

type StatusTab = 'all' | 'OK' | 'WARN' | 'EXPIRED';
type View = 'active' | 'retired';

/** URL ?cat= shortcodes → status sub-tab. */
const CAT_PARAM: Record<string, StatusTab> = {
  ok: 'OK',
  warn: 'WARN',
  expired: 'EXPIRED',
};
// UNTRACKED molds (blank/0 PCS lifespan → no computable ratio) are dropped from this screen entirely
// (customer decision 2026-07-14): they are not a bucket and must not swell 'Tất cả'/'Tổng khuôn' either.
const TAB_ORDER = ['OK', 'WARN', 'EXPIRED'] as const satisfies readonly MoldStatus[];
const TAB_I18N: Record<(typeof TAB_ORDER)[number], string> = {
  OK: 'mold.overview.tab.ok',
  WARN: 'mold.overview.tab.warn',
  EXPIRED: 'mold.overview.tab.expired',
};

/** Usage-bar fill colour by status (mirrors the wall tile). */
const BAR_COLOR: Record<MoldStatus, string> = {
  OK: 'var(--success)',
  WARN: 'var(--warn)',
  EXPIRED: 'var(--danger)',
  UNTRACKED: 'var(--muted)',
};

export default function MoldPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const { data } = useMolds();
  // Backend order — do NOT re-sort. UNTRACKED rows are excluded up-front so every count on the screen
  // (view tab, sub-tabs, 'Tổng khuôn') is over the same tracked-mold set the KPI buckets already use.
  const activeRows: MoldRow[] = useMemo(
    () => (data?.items ?? []).filter((r) => r.status !== 'UNTRACKED'),
    [data],
  );
  const { data: retiredData } = useRetiredMolds();
  const retiredRows: MoldRow[] = retiredData?.items ?? [];
  const { data: summary } = useMoldLifecycle();

  // A ?cat= deep-link opens the active view on that status sub-tab; else active/all.
  const initStatus: StatusTab = CAT_PARAM[params.get('cat') ?? ''] ?? 'all';
  const [view, setView] = useState<View>('active');
  const [statusTab, setStatusTab] = useState<StatusTab>(initStatus);
  const [supplier, setSupplier] = useState<string>(params.get('ncc') ?? 'all');
  const [search, setSearch] = useState('');

  const [selected, setSelected] = useState<MoldRow | null>(null);

  const isRetired = view === 'retired';
  const baseRows = isRetired ? retiredRows : activeRows;

  // KPI drill-down: land on the status sub-tab the clicked number counts. The buckets are computed
  // over ACTIVE molds only, so a click made from the retired view must return to the active one.
  const showStatus = (s: StatusTab) => {
    setView('active');
    setStatusTab(s);
  };

  // Switching the top-level view resets the panel filters (supplier options differ between sources).
  const switchView = (v: View) => {
    setView(v);
    setSupplier('all');
    setSearch('');
    if (v === 'active') setStatusTab('all');
  };

  // Supplier options keyed by NCC CODE (rows with a null code are excluded), derived from the rows of
  // the current source (active vs retired). The dropdown is labelled by code.
  const supplierOptions = useMemo(
    () =>
      [...new Set(baseRows.map((r) => r.supplierCode).filter((c): c is string => !!c))].sort(),
    [baseRows],
  );

  // Snap a stale/typo'd ?ncc= deep-link (or a supplier that vanished from the current source) back
  // to 'all' so the NCC select never renders blank over a silently-empty list.
  useResetWhenOutOfOptions(supplier, supplierOptions, () => setSupplier('all'));

  // Active rows after the panel filters (supplier + search) — drives the status sub-tab counts.
  const activeFilteredByPanel = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRows.filter((r) => {
      const supplierOk = supplier === 'all' || r.supplierCode === supplier;
      const haystack = `${r.drawingCode ?? ''} ${r.partName ?? ''}`.toLowerCase();
      return supplierOk && (!q || haystack.includes(q));
    });
  }, [activeRows, supplier, search]);

  const statusCounts = useMemo(
    () => ({
      all: activeFilteredByPanel.length,
      OK: activeFilteredByPanel.filter((r) => r.status === 'OK').length,
      WARN: activeFilteredByPanel.filter((r) => r.status === 'WARN').length,
      EXPIRED: activeFilteredByPanel.filter((r) => r.status === 'EXPIRED').length,
    }),
    [activeFilteredByPanel],
  );

  const visible = useMemo(() => {
    if (isRetired) {
      // Retired: NCC + Search (by drawing/part). The Status filter is dropped (no buckets here).
      const q = search.trim().toLowerCase();
      return retiredRows.filter((r) => {
        const supplierOk = supplier === 'all' || r.supplierCode === supplier;
        const haystack = `${r.drawingCode ?? ''} ${r.partName ?? ''}`.toLowerCase();
        return supplierOk && (!q || haystack.includes(q));
      });
    }
    if (statusTab === 'all') return activeFilteredByPanel;
    return activeFilteredByPanel.filter((r) => r.status === statusTab);
  }, [isRetired, retiredRows, supplier, search, statusTab, activeFilteredByPanel]);

  const reset = () => {
    setView('active');
    setStatusTab('all');
    setSupplier('all');
    setSearch('');
  };

  return (
    <IqcShell current={t('mold.title')}>
      {/* Page header + top-level view tabs */}
      <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
        <h1
          className="text-2xl font-bold"
          style={{ color: 'var(--accent-2)', textShadow: '0 0 14px rgba(125,211,252,0.3)' }}
        >
          {t('mold.overview.heading')}
        </h1>
        <div className="flex items-center gap-2">
          <button
            className={`tab ${view === 'active' ? 'active' : ''}`}
            onClick={() => switchView('active')}
          >
            {t('mold.overview.tab.inUse')}{' '}
            <span className="numeric ml-1">({activeRows.length})</span>
          </button>
          <button
            className={`tab ${view === 'retired' ? 'active' : ''}`}
            onClick={() => switchView('retired')}
          >
            {t('mold.overview.tab.retired')}{' '}
            <span className="numeric ml-1">({retiredRows.length})</span>
          </button>
        </div>
      </div>

      {/* Status sub-tabs — only inside the "Đang sử dụng" view */}
      {!isRetired && (
        <div className="flex items-center gap-2 mb-5 flex-wrap">
          <button
            className={`tab ${statusTab === 'all' ? 'active' : ''}`}
            onClick={() => setStatusTab('all')}
          >
            {t('mold.overview.tab.all')} <span className="numeric ml-1">({statusCounts.all})</span>
          </button>
          {TAB_ORDER.map((s) => (
            <button
              key={s}
              className={`tab ${statusTab === s ? 'active' : ''}`}
              onClick={() => setStatusTab(s)}
            >
              {t(TAB_I18N[s])} <span className="numeric ml-1">({statusCounts[s]})</span>
            </button>
          ))}
        </div>
      )}

      {/* KPI strip — always the active lifecycle summary (retired molds are out of the active buckets).
          Each card drills into its own status sub-tab; since the buckets are active-only, a click from
          the "Đã thanh lý" view switches back to "Đang sử dụng" so the number and the table agree. */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <KpiCard
          label={t('mold.overview.kpi.total')}
          value={activeRows.length}
          card="stat-card-cyan"
          tone="glow-cyan"
          onClick={() => showStatus('all')}
          title={t('mold.overview.kpi.drill')}
        />
        <KpiCard
          label={t('mold.overview.kpi.ok')}
          value={summary?.totalActive ?? 0}
          card="stat-card-green"
          tone="glow-green"
          onClick={() => showStatus('OK')}
          title={t('mold.overview.kpi.drill')}
        />
        <KpiCard
          label={t('mold.overview.kpi.warn')}
          value={summary?.totalWarning ?? 0}
          card="stat-card-yellow"
          tone="glow-yellow"
          onClick={() => showStatus('WARN')}
          title={t('mold.overview.kpi.drill')}
        />
        <KpiCard
          label={t('mold.overview.kpi.expired')}
          value={summary?.totalExpired ?? 0}
          card="stat-card-red"
          tone="glow-red"
          onClick={() => showStatus('EXPIRED')}
          title={t('mold.overview.kpi.drill')}
        />
      </div>

      {/* Filter bar — fields left-aligned at natural widths (not stretched); Reset sits beside them.
          Retired view drops the Status column (NCC + Search still apply). */}
      <div className="panel p-4 mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <div style={{ width: 240 }}>
            <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
              {t('mold.overview.filter.supplier')}
            </label>
            <select
              className="select w-full"
              aria-label={t('mold.overview.filter.supplier')}
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
            >
              <option value="all">{t('mold.overview.filter.all')}</option>
              {supplierOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Status is controlled by the count-bearing sub-tab chips above — no duplicate <select>. */}
          <div style={{ width: 360, maxWidth: '100%' }}>
            <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
              {t('mold.overview.filter.search')}
            </label>
            <input
              type="text"
              className="input w-full"
              aria-label={t('mold.overview.filter.search')}
              placeholder={t('mold.overview.filter.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <button className="btn btn-ghost" onClick={reset}>
            {t('mold.overview.filter.reset')}
          </button>
        </div>
      </div>

      {/* Mold list table */}
      <section className="panel overflow-hidden">
        <div
          className="px-4 py-3 flex items-center justify-between"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <h2 className="font-bold text-base" style={{ color: 'var(--accent-2)' }}>
            {t('mold.overview.list.heading')}
          </h2>
          <span className="text-sm" style={{ color: 'var(--muted)' }}>
            {t('mold.overview.list.results', { count: visible.length })}
          </span>
        </div>
        <div style={{ maxHeight: 620, overflow: 'auto' }}>
          <table className="detail">
            <thead>
              <tr>
                <th>{t('mold.overview.table.stt')}</th>
                {/* Mã + Tên linh kiện are ONE column (code above, name below) — customer 2026-07-14. */}
                <th>{t('mold.overview.table.code')}</th>
                <th>{t('mold.overview.table.supplier')}</th>
                <th>{t('mold.overview.table.model')}</th>
                <th>{t('mold.overview.table.cav')}</th>
                <th className="num">{t(isRetired ? 'mold.overview.table.used' : 'mold.overview.table.current')}</th>
                <th className="num">{t('mold.overview.table.max')}</th>
                <th className="num">{t('mold.overview.table.remaining')}</th>
                <th>{t('mold.overview.table.ratio')}</th>
                {/* Ghi chú = col L 'Tình trạng' raw text. Retired rows already show it in the status
                    column (cancellation reason), so it is only a separate column in the active view. */}
                {!isRetired && <th>{t('mold.overview.table.note')}</th>}
                <th>{t('mold.overview.table.status')}</th>
                {isRetired && <th>{t('mold.usageHistory.action')}</th>}
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 && (
                <tr>
                  {/* 11 columns either way: active has Ghi chú, retired has the history-action cell. */}
                  <td colSpan={11} className="center" style={{ color: 'var(--muted)', padding: 40 }}>
                    {t('mold.overview.empty')}
                  </td>
                </tr>
              )}
              {visible.map((r, i) => (
                <tr
                  key={r.id}
                  // Retired rows are not clickable — the detail modal is only for active molds; retired
                  // molds open their usage history via the "Lịch sử" button instead.
                  tabIndex={isRetired ? undefined : 0}
                  aria-label={isRetired ? undefined : `${r.drawingCode} · ${r.supplierCode ?? r.supplierName ?? DASH}`}
                  onClick={isRetired ? undefined : () => setSelected(r)}
                  onKeyDown={
                    isRetired
                      ? undefined
                      : (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelected(r);
                          }
                        }
                  }
                >
                  <td className="numeric center" style={{ color: 'var(--muted)' }}>
                    {i + 1}
                  </td>
                  <td>
                    <div className="numeric font-semibold" style={{ color: 'var(--accent)' }}>
                      {r.drawingCode}
                    </div>
                    <div className="wrap text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
                      {r.partName ?? DASH}
                    </div>
                  </td>
                  <td className="font-semibold">{r.supplierCode ?? r.supplierName ?? DASH}</td>
                  <td className="numeric" style={{ color: 'var(--text)' }}>
                    {r.model ?? DASH}
                  </td>
                  <td className="numeric">{formatCav(r)}</td>
                  <td className="numeric num">{r.currentShots?.toLocaleString('en-US') ?? DASH}</td>
                  <td className="numeric num">{r.targetShots?.toLocaleString('en-US') ?? DASH}</td>
                  <td className="numeric num">{formatRemaining(r)}</td>
                  <td className="numeric">
                    {isRetired || r.percent == null ? (
                      formatRatio(r.percent)
                    ) : (
                      // Active list: a % USED progress bar inline with the ratio (skipped for retired).
                      <div className="flex items-center gap-2">
                        <div
                          style={{
                            width: 64,
                            height: 5,
                            borderRadius: 3,
                            background: 'rgba(148,163,184,0.16)',
                            overflow: 'hidden',
                            flexShrink: 0,
                          }}
                        >
                          <div
                            style={{
                              height: '100%',
                              width: `${Math.min(100, Math.max(0, r.percent * 100))}%`,
                              background: BAR_COLOR[r.status],
                            }}
                          />
                        </div>
                        <span style={{ minWidth: 38, display: 'inline-block' }}>
                          {formatRatio(r.percent)}
                        </span>
                      </div>
                    )}
                  </td>
                  {!isRetired && (
                    <td className="wrap" style={{ color: 'var(--text)' }}>
                      {r.statusText ?? DASH}
                    </td>
                  )}
                  <td>
                    {isRetired ? (
                      // Retired rows: show the cancellation reason (status_text), NOT the usage-ratio
                      // chip — a stopped mold reading "OK/Cảnh báo" is misleading (UX decision 2026-06-19).
                      <span style={{ color: 'var(--muted)' }}>{r.statusText ?? DASH}</span>
                    ) : (
                      <span className={STATUS_CHIP_CLASS[r.status]}>
                        {t(`mold.overview.status.${r.status}`)}
                      </span>
                    )}
                  </td>
                  {isRetired && (
                    <td onClick={(e) => e.stopPropagation()}>
                      <button
                        className="btn btn-ghost"
                        aria-label={`${t('mold.usageHistory.action')} ${r.drawingCode}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/mold/retired/${r.id}/history`);
                        }}
                      >
                        {t('mold.usageHistory.action')}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected && <MoldModal row={selected} onClose={() => setSelected(null)} />}
    </IqcShell>
  );
}
