/**
 * IPQC overview — VIEW 1 "Danh sách đo" (mockup/detail-ipqc.html, section #view-list).
 *
 * Machine tab bar + filter panel + lots table.
 *
 * Date-range semantics: a single month picker (like IQC/OQC). The picked `YYYY-MM` maps to the
 * inclusive [first day, last day] range passed to the API as from/to.
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { IpqcMachine } from '@/api/ipqc/types';
import { useIpqcLots, useIpqcMachineSummary, useIpqcSkus } from '@/api/ipqc/lots';
import { useIpqcDisplay } from '@/api/settings/settings';
import KpiCard from '@/components/common/KpiCard';
import { SelectOption, SearchableSelect } from '@/components/common/SearchableSelect';
import { MonthPicker } from '@/components/common/MonthPicker';
import { buildMonthOptions, monthToRange } from '@/pages/iqc/overview/months';
import IqcShell from '@/pages/iqc/IqcShell';
import './ipqc.css';
import { MACHINES } from './ipqcConfig';

// --- constants ---------------------------------------------------------------

const PAGE_SIZE = 50;
const DEFAULT_MACHINE = MACHINES[0].id as IpqcMachine;

// "Đánh giá" filter values → filter.result (mirrors OqcListPane): ○ OK / ✕ NG / △ Sát NG.
const RESULT_VALUES = ['ok', 'ng', 'warn'] as const;
const RESULT_GLYPH: Record<(typeof RESULT_VALUES)[number], string> = { ok: '○', ng: '✕', warn: '△' };

/** Placeholder while the KPI numbers are still loading (mirrors the IQC strip). */
const DASH = '—';

/** Validate a raw `?result=` value from the URL; anything else falls back to no filter ('all'). */
function resultFromParam(raw: string | null): 'all' | 'ok' | 'ng' | 'warn' {
  return raw === 'ok' || raw === 'ng' || raw === 'warn' ? raw : 'all';
}

/** ISO YYYY-MM-DD → DD-MM-YYYY for display. */
function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d && m && y ? `${d}-${m}-${y}` : iso;
}

// --- sub-components ----------------------------------------------------------

interface VerdictChipProps {
  verdict: 'OK' | 'NG';
}

function VerdictChip({ verdict }: VerdictChipProps) {
  const cls = verdict === 'OK' ? 'chip chip-green' : 'chip chip-red';
  return <span className={cls}>{verdict}</span>;
}

// --- main page ---------------------------------------------------------------

// Joins code + model in one dropdown value; a control char cannot occur in either.
const SKU_MODEL_SEP = '\u001f';

export default function IpqcOverviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  // Machine is driven by ?machine= query param; defaults to first machine.
  const machineParam = params.get('machine') ?? '';
  const activeMachine: IpqcMachine =
    MACHINES.some((m) => m.id === machineParam)
      ? (machineParam as IpqcMachine)
      : DEFAULT_MACHINE;

  // TAPE files carry no drawing number (its sku is just the model code), so the whole "Mã bản vẽ"
  // column and its filter are dropped for TAPE.
  const showDrawing = activeMachine !== 'TAPE';

  // Rolling 12-month window (newest first); months[0] is the current month and the default.
  const months = useMemo(() => buildMonthOptions(), []);

  // Month is driven by ?month=YYYY-MM (like machine) so it survives a back-navigation from the
  // phiếu detail; defaults to the current month. SKU stays local (not preserved on back).
  const monthParam = params.get('month') ?? '';
  const month = /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : months[0].value;

  const [sku, setSku] = useState<string>('all');
  // Seeded from ?result= so the wall's △ card can deep-link straight into the Sát NG list.
  const [result, setResult] = useState<'all' | 'ok' | 'ng' | 'warn'>(() =>
    resultFromParam(params.get('result')),
  );
  const [page, setPage] = useState(0);

  // Cài đặt › Hiển thị IPQC. When NG is hidden every lot reads as OK: the NG card and the NG filter
  // option go, the OK card counts OK + NG, and an NG verdict chip renders OK. undefined = still
  // loading → verdict-bearing numbers/chips wait (no NG flash); an errored read falls back to showing.
  const ipqcDisplay = useIpqcDisplay();
  const showNg = ipqcDisplay.data?.showNg ?? (ipqcDisplay.isError ? true : undefined);
  const hideNg = showNg === false;
  // A stale ?result=ng (or a pick made before the setting loaded) must not narrow to rows shown as OK.
  const effectiveResult = hideNg && result === 'ng' ? 'all' : result;

  // ?result= is a one-shot arrival intent. Apply it, then strip it so a later Reset or machine switch
  // doesn't silently re-arm the filter from a stale URL param. Applying here (not only in the useState
  // initializer above) matters when the param lands on an ALREADY-MOUNTED page — the wall's OK/NG/△
  // cards deep-link with a machine, and without this the filter would be dropped, not applied.
  useEffect(() => {
    if (!params.has('result')) return;
    setResult(resultFromParam(params.get('result')));
    setPage(0);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('result');
        return next;
      },
      { replace: true },
    );
  }, [params, setParams]);

  // --- derived filter object -------------------------------------------------

  const filter = useMemo(() => {
    const f: {
      machine: IpqcMachine;
      sku?: string;
      model?: string;
      from?: string;
      to?: string;
      result?: 'ok' | 'ng' | 'warn';
    } = { machine: activeMachine };
    if (sku !== 'all') {
      const [code, model] = sku.split(SKU_MODEL_SEP);
      f.sku = code;
      if (model !== undefined) f.model = model;
    }
    // Hidden NG ⇒ "OK" means every lot (each lot's verdict is OK or NG), so send no result filter.
    if (effectiveResult !== 'all' && !(hideNg && effectiveResult === 'ok')) f.result = effectiveResult;
    // Narrow to the picked month's inclusive [first, last] day range.
    const { from, to } = monthToRange(month);
    if (from && to) {
      f.from = from;
      f.to = to;
    }
    return f;
  }, [activeMachine, sku, effectiveResult, hideNg, month]);

  const { data, isLoading } = useIpqcLots(page, PAGE_SIZE, filter);
  const rows = data?.items ?? [];
  const meta = data?.meta;

  // --- KPI cards -------------------------------------------------------------
  // Scoped to the machine tab + month ONLY: they are the buckets the operator clicks INTO, so they
  // must not shrink to the mã-bản-vẽ / đánh-giá selection they produce.
  const { data: kpiData } = useIpqcMachineSummary(activeMachine, month);
  const kpi = kpiData && showNg !== undefined ? kpiData : undefined;

  // --- SKU options for the active machine ------------------------------------
  // Sourced from the ACTIVE "Mã IPQC" registry entries of that machine (GET /api/ipqc/skus),
  // so the dropdown lists every whitelisted code — including ones with no ingested lots yet.

  const { data: skuData } = useIpqcSkus(activeMachine);

  // One pin drawing can feed several PIN models (one registry entry per bobin). Such a code gets a
  // whole-code option plus one per model, so the list can narrow to a model; a single-entry code keeps
  // filtering on the code alone, since its lots may carry the Excel model rather than the registry's.
  const skuOptions: SelectOption[] = useMemo(() => {
    const base: SelectOption[] = [{ value: 'all', label: t('ipqc.filter.sku_all') }];
    const modelsByCode = new Map<string, (string | null)[]>();
    for (const opt of skuData ?? []) {
      modelsByCode.set(opt.sku, [...(modelsByCode.get(opt.sku) ?? []), opt.model]);
    }
    for (const [code, models] of modelsByCode) {
      const named = [...new Set(models.filter((m): m is string => !!m))];
      if (named.length <= 1) {
        base.push({ value: code, label: named[0] ? `${code} · ${named[0]}` : code });
        continue;
      }
      base.push({ value: code, label: `${code} · ${t('ipqc.filter.model_all')}` });
      for (const m of named) base.push({ value: `${code}${SKU_MODEL_SEP}${m}`, label: `${code} · ${m}` });
    }
    return base;
  }, [skuData, t]);

  // --- event handlers --------------------------------------------------------

  function selectMachine(machineId: string) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('machine', machineId);
      return next;
    });
    // Reset SKU when switching machines (per mockup buildTabs logic).
    setSku('all');
    setPage(0);
  }

  function handleSkuChange(value: string) {
    setSku(value);
    setPage(0);
  }

  function handleMonthChange(value: string) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('month', value);
      return next;
    });
    setPage(0);
  }

  function handleReset() {
    // Keep active machine; reset all other filters (per mockup's $reset handler).
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('month');
      return next;
    });
    setSku('all');
    setResult('all');
    setPage(0);
  }

  /** Card click → "Đánh giá" filter. Re-clicking the active card clears it (back to all lots). */
  function applyResult(next: 'all' | 'ok' | 'ng' | 'warn') {
    setResult((prev) => (prev === next ? 'all' : next));
    setPage(0);
  }

  function handleRowClick(id: number) {
    navigate(`/ipqc/phieu/${id}`);
  }

  // --- render ----------------------------------------------------------------

  return (
    <IqcShell current={t('ipqc.title')} screenClass="ipqc-screen">
      {/* Page header */}
      <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold page-title">
            {t('ipqc.heading')}{' '}
            <span style={{ color: 'var(--muted)', fontWeight: 500, fontSize: 16 }}>
              — {t('ipqc.subtitle')}
            </span>
          </h1>
        </div>
      </div>

      {/* Machine tab bar */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        {MACHINES.map((m) => (
          <button
            key={m.id}
            className={`tab${activeMachine === m.id ? ' active' : ''}`}
            onClick={() => selectMachine(m.id)}
          >
            {m.name}
          </button>
        ))}
      </div>

      {/* KPI strip — Kế hoạch (plan workbook) + the month's measured buckets for this machine.
          The three measured cards drill into the "Đánh giá" filter below; "Kế hoạch" has no lot
          bucket behind it, so it clears the filter instead of narrowing to a number it can't produce. */}
      <div className={`grid ${hideNg ? 'grid-cols-3' : 'grid-cols-4'} gap-4 mb-6`} data-testid="ipqc-kpi-strip">
        <KpiCard
          label={t('ipqc.kpi.plan')}
          value={kpi ? kpi.plannedCount : DASH}
          card="stat-card-cyan"
          tone="glow-cyan"
          testid="ipqc-kpi-plan"
          onClick={() => applyResult('all')}
          title={t('ipqc.kpi.drill_all')}
        />
        <KpiCard
          label={t('ipqc.kpi.ok')}
          value={kpi ? (hideNg ? kpi.okCount + kpi.ngCount : kpi.okCount) : DASH}
          card="stat-card-green"
          tone="glow-green"
          testid="ipqc-kpi-ok"
          onClick={() => applyResult('ok')}
          title={t('ipqc.kpi.drill_list')}
        />
        {!hideNg && (
          <KpiCard
            label={t('ipqc.kpi.ng')}
            value={kpi ? kpi.ngCount : DASH}
            card="stat-card-red"
            tone="glow-red"
            testid="ipqc-kpi-ng"
            onClick={() => applyResult('ng')}
            title={t('ipqc.kpi.drill_list')}
          />
        )}
        <KpiCard
          label={t('ipqc.kpi.warn')}
          value={kpi ? kpi.warnCount : DASH}
          card="stat-card-yellow"
          tone="glow-yellow"
          testid="ipqc-kpi-warn"
          onClick={() => applyResult('warn')}
          title={t('ipqc.kpi.drill_list')}
        />
      </div>

      {/* Filter panel — controls packed to the left (flex row, not a stretched grid). */}
      <div className="panel p-4 mb-6">
        <div className="flex flex-wrap gap-3 items-end">
          {/* Mã bản vẽ — hidden for TAPE (no drawing number) */}
          {showDrawing && (
            <div style={{ width: 260 }}>
              <label
                className="text-xs uppercase tracking-wider block mb-1"
                style={{ color: 'var(--muted)' }}
              >
                {t('ipqc.filter.sku')}
              </label>
              <SearchableSelect
                options={skuOptions}
                value={sku}
                onChange={handleSkuChange}
                placeholder={t('ipqc.filter.sku_all')}
                searchPlaceholder={t('ipqc.filter.sku_search')}
                ariaLabel={t('ipqc.filter.sku')}
              />
            </div>
          )}

          {/* Tháng — same width as Mã bản vẽ */}
          <div style={{ width: 260 }}>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('ipqc.filter.month')}
            </label>
            <MonthPicker
              value={month}
              onChange={handleMonthChange}
              currentValue={months[0].value}
              clearable={false}
              ariaLabel={t('ipqc.filter.month')}
            />
          </div>

          {/* Đánh giá — OK / NG / Sát NG */}
          <div style={{ width: 200 }}>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('ipqc.filter.result')}
            </label>
            <select
              className="select w-full"
              style={{ height: 38 }}
              aria-label={t('ipqc.filter.result')}
              value={effectiveResult}
              onChange={(e) => {
                setResult(e.target.value as 'all' | 'ok' | 'ng' | 'warn');
                setPage(0);
              }}
            >
              <option value="all">{t('ipqc.filter.result_all')}</option>
              {RESULT_VALUES.filter((r) => !(hideNg && r === 'ng')).map((r) => (
                <option key={r} value={r}>
                  {RESULT_GLYPH[r]} {t(`ipqc.result.${r}`)}
                </option>
              ))}
            </select>
          </div>

          {/* Reset */}
          <button
            className="btn btn-ghost justify-center"
            style={{ height: 38, width: 110 }}
            onClick={handleReset}
          >
            {t('ipqc.filter.reset')}
          </button>
        </div>
      </div>

      {/* Lots table */}
      {/* overflow:auto inline so it beats the global `.panel:not(.overflow-hidden){overflow:visible}`
          rule (that rule lets the filter dropdown escape its panel); without it maxHeight clips the
          box but rows overflow visibly and the pagination bar overlaps them. */}
      <div className="panel p-4" style={{ maxHeight: 720, overflow: 'auto' }}>
        <table className="detail">
          <thead>
            <tr>
              <th>{t('ipqc.list.col_date')}</th>
              <th className="center">{t('ipqc.list.col_shift')}</th>
              {showDrawing && <th>{t('ipqc.list.col_sku')}</th>}
              <th>{t('ipqc.list.col_model')}</th>
              <th className="center">{t('ipqc.list.col_machine_no')}</th>
              <th>{t('ipqc.list.col_operator')}</th>
              <th className="center">{t('ipqc.list.col_warn')}</th>
              <th className="center">{t('ipqc.list.col_verdict')}</th>
              <th className="center">{t('ipqc.list.col_view')}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td
                  colSpan={showDrawing ? 9 : 8}
                  className="center"
                  style={{ color: 'var(--muted)', padding: 28 }}
                >
                  {t('ipqc.list.loading')}
                </td>
              </tr>
            )}
            {!isLoading && rows.length === 0 && (
              <tr>
                <td
                  colSpan={showDrawing ? 9 : 8}
                  className="center"
                  style={{ color: 'var(--muted)', padding: 28 }}
                >
                  {t('ipqc.list.empty')}
                </td>
              </tr>
            )}
            {!isLoading &&
              rows.map((r) => (
                <tr
                  key={r.id}
                  className="clickable"
                  style={{ cursor: 'pointer' }}
                  onClick={() => handleRowClick(r.id)}
                >
                  <td className="numeric">{fmtDate(r.inspectionDate)}</td>
                  <td className="center">{r.shift ?? '—'}</td>
                  {showDrawing && (
                    <td>
                      <span className="font-semibold" style={{ color: 'var(--text)' }}>
                        {r.sku}
                      </span>
                    </td>
                  )}
                  <td>
                    <span style={{ color: 'var(--muted)' }}>{r.model ?? '—'}</span>
                  </td>
                  {/* Máy số is "" (not null) when neither the sheet header nor the file name carried
                      one — WELD sheets never do — so the em-dash needs the blank check too. */}
                  <td className="center numeric">{r.machineNo || '—'}</td>
                  <td>{r.operator ?? '—'}</td>
                  {/* "Sát NG" — count of near-NG (△) dimensions in the lot; em-dash when none.
                      Mirrors the OQC list's warn column (orange + bold when > 0). */}
                  <td
                    className="center numeric"
                    style={
                      r.warnCount > 0
                        ? { color: 'var(--warn)', fontWeight: 600 }
                        : { color: 'var(--muted)' }
                    }
                  >
                    {r.warnCount > 0 ? r.warnCount : '—'}
                  </td>
                  <td className="center">
                    {showNg === undefined ? '—' : <VerdictChip verdict={hideNg ? 'OK' : r.verdict} />}
                  </td>
                  <td className="center">
                    <span className="chip chip-cyan">{t('ipqc.chip.view')}</span>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* Pagination — only shown when multiple pages exist */}
      {meta && meta.totalPages > 1 && (
        <div
          className="flex items-center justify-between flex-wrap gap-2 mt-3"
          style={{ color: 'var(--muted)', fontSize: 13 }}
        >
          <span>
            {t('common.pagination.page', { current: meta.page + 1, total: meta.totalPages })}
          </span>
          <div className="flex items-center gap-2">
            <button
              className="btn btn-ghost"
              disabled={meta.first}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              ‹ {t('common.pagination.prev')}
            </button>
            <button
              className="btn btn-ghost"
              disabled={meta.last}
              onClick={() => setPage((p) => p + 1)}
            >
              {t('common.pagination.next')} ›
            </button>
          </div>
        </div>
      )}
    </IqcShell>
  );
}
