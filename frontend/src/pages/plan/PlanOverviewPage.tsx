import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ReactECharts from 'echarts-for-react';
import { usePlanProgress } from '@/api/plan/progress';
import type { PlanProgressDay } from '@/api/plan/types';
import { CHART_COLORS } from '@/components/charts/echartsTheme';
import IqcShell from '../iqc/IqcShell';
import { MonthPicker } from '@/components/common/MonthPicker';
import { buildMonthOptions } from '../iqc/overview/months';
import {
  laneOf,
  laneVerdict,
  planDateGate,
  planKpis,
  remainingOf,
  type PlanDateGate,
  type PlanKpis,
  type PlanStatusKey,
  type PlanVertical,
} from './planStatus';
import PlanDayModal from './PlanDayModal';
import PlanDayLotsModal from './PlanDayLotsModal';

const DASH = '—';

/** Marks where the IQC column group ends and the OQC one begins — without it the eye loses track of
 *  which vertical a Plan/Done/Status/Ghi chú lane belongs to when scanning across ten columns. */
const GROUP_DIVIDER = { borderLeft: '1px solid rgba(148,163,184,0.14)' };

/** ISO "2026-05-27" → "27/05" for the compact date column (mockup `r.d`). */
function ddmm(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** Sentinel for "no filter". A literal rather than `''` so an option value is never falsy. */
const ALL = 'all';

/** The statuses a day can carry, in the order the legend reads them. `none` ("—") is offered too:
 *  "which days had nothing planned at all" is a real question on a month with holidays. */
const STATUS_KEYS: PlanStatusKey[] = ['ok', 'inprogress', 'notstarted', 'late', 'none'];

/** Does this row's verdict for one vertical pass the filter? Judged with the SAME `laneVerdict` +
 *  gate the chip renders with, so what the filter selects is exactly what the reader sees. */
function statusMatches(
  r: PlanProgressDay,
  v: PlanVertical,
  gate: PlanDateGate,
  want: string,
): boolean {
  if (want === ALL) return true;
  const lane = laneOf(r, v);
  return laneVerdict(v, lane.plan, lane.done, lane.inProgress, r.date, gate).key === want;
}

/**
 * ECharts option for the stacked plan-vs-done bar, ported from mockup/detail-plan.html. `days` must be
 * ascending (oldest → newest, left → right). Three segments per stack: đã đo + đang đo + the muted
 * grey remainder up to plan.
 *
 * "Đang đo" is its own segment rather than being folded into either neighbour, and the remainder goes
 * through the same `remainingOf` the chips and KPI cards use. Both matter: while the remainder was
 * `plan − done`, a day whose outstanding lots were all under inspection drew a grey gap here while the
 * table on the same screen read "Đạt · còn 0" — the chart contradicted the row beside it. Subtracting
 * inProgress without drawing it would have fixed the contradiction by making the bar stop short of
 * plan, trading one wrong reading for another.
 *
 * Colour follows the wall tile: đang đo is the SAME hue as its vertical at lower opacity, never a
 * third hue — the two are quantities of the same work, and a distinct hue would read as a verdict.
 */
function buildChartOption(days: PlanProgressDay[]) {
  const cats = days.map((d) => ddmm(d.date));
  const iqcDone = days.map((d) => d.iqcDone);
  const iqcProg = days.map((d) => d.iqcInProgress);
  const iqcRemain = days.map((d) => remainingOf(d.iqcPlan, d.iqcDone, d.iqcInProgress));
  const oqcDone = days.map((d) => d.oqcDone);
  const oqcProg = days.map((d) => d.oqcInProgress);
  const oqcRemain = days.map((d) => remainingOf(d.oqcPlan, d.oqcDone, d.oqcInProgress));
  return {
    grid: { left: 36, right: 12, top: 16, bottom: 28 },
    tooltip: {
      trigger: 'axis',
      textStyle: { fontSize: 12 },
      formatter: (ps: { dataIndex: number }[]) => {
        // The in-progress count is named here too: without it the tooltip reads "5/8" on a day the
        // table calls "Đạt", and the reader has no way to see the other 3 are on the machine.
        const d = days[ps[0].dataIndex];
        const lane = (done: number, prog: number, plan: number) =>
          prog > 0 ? `${done}/${plan} (+${prog})` : `${done}/${plan}`;
        return `${ddmm(d.date)}<br/>IQC: ${lane(d.iqcDone, d.iqcInProgress, d.iqcPlan)}`
          + `<br/>OQC: ${lane(d.oqcDone, d.oqcInProgress, d.oqcPlan)}`;
      },
    },
    xAxis: {
      type: 'category',
      data: cats,
      axisLine: { lineStyle: { color: 'rgba(148,163,184,0.18)' } },
      axisLabel: { color: CHART_COLORS.muted, fontSize: 10, fontFamily: 'Fira Code' },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      axisLabel: { color: CHART_COLORS.muted, fontSize: 10, fontFamily: 'Fira Code' },
      splitLine: { lineStyle: { color: 'rgba(148,163,184,0.06)' } },
    },
    series: [
      { name: 'IQC Done', type: 'bar', stack: 'iqc', data: iqcDone, itemStyle: { color: CHART_COLORS.accent } },
      { name: 'IQC in progress', type: 'bar', stack: 'iqc', data: iqcProg, itemStyle: { color: 'rgba(56,189,248,0.42)' } },
      { name: 'IQC remain', type: 'bar', stack: 'iqc', data: iqcRemain, itemStyle: { color: 'rgba(148,163,184,0.30)' } },
      { name: 'OQC Done', type: 'bar', stack: 'oqc', data: oqcDone, itemStyle: { color: CHART_COLORS.success } },
      { name: 'OQC in progress', type: 'bar', stack: 'oqc', data: oqcProg, itemStyle: { color: 'rgba(34,197,94,0.42)' } },
      { name: 'OQC remain', type: 'bar', stack: 'oqc', data: oqcRemain, itemStyle: { color: 'rgba(148,163,184,0.30)' } },
    ],
  };
}

/**
 * "Chi tiết Số lô đo theo kế hoạch" (wall Block 06 detail) — a single dark screen: page header with
 * IQC/OQC legend + month picker, one KPI card per vertical (completion % + đạt/cảnh báo/trễ day
 * counts), a stacked plan-vs-done bar chart, and a per-day table.
 *
 * IQC and OQC are kept apart end-to-end — a KPI card each, and their own Plan/Done/Status column
 * group in the table — because the two verticals run at very different rates; a single blended
 * figure (one "Hoàn thành %", one status chip) hides which of them is actually behind.
 */
export default function PlanOverviewPage() {
  const { t } = useTranslation();
  const months = useMemo(() => buildMonthOptions(), []);
  const [month, setMonth] = useState(months[0].value);
  const [openDay, setOpenDay] = useState<{ date: string; vertical: PlanVertical } | null>(null);
  const [openLots, setOpenLots] = useState<{ date: string; vertical: PlanVertical } | null>(null);
  const [dayFilter, setDayFilter] = useState<string>(ALL);
  const [statusFilter, setStatusFilter] = useState<Record<PlanVertical, string>>({
    iqc: ALL,
    oqc: ALL,
  });
  const { data } = usePlanProgress(month);

  // API returns days newest-first. The table shows newest-first (as-is); the chart is ascending.
  // Both derivations are trivial (≤31 rows) so they run inline each render, like the mockup.
  const rows: PlanProgressDay[] = data?.days ?? [];
  const ascending = [...rows].reverse();
  const iqcKpi = planKpis(rows, 'iqc');
  const oqcKpi = planKpis(rows, 'oqc');
  // One gate per vertical for the whole month, shared by every row's chip — the OQC grace day is a
  // property of the feed (the last day that had a plan), not of the row being rendered.
  const gates = { iqc: planDateGate(rows, 'iqc'), oqc: planDateGate(rows, 'oqc') };

  // Filters narrow the DAY LIST only — the KPI cards and the chart keep summarizing the whole month.
  // Filtering them too would make "Hoàn thành 80%" mean "80% of the days I happen to be looking at",
  // which is a different number wearing the same label.
  const visibleRows = rows.filter(
    (r) =>
      (dayFilter === ALL || r.date === dayFilter) &&
      statusMatches(r, 'iqc', gates.iqc, statusFilter.iqc) &&
      statusMatches(r, 'oqc', gates.oqc, statusFilter.oqc),
  );
  const filtered = dayFilter !== ALL || statusFilter.iqc !== ALL || statusFilter.oqc !== ALL;

  return (
    <IqcShell current={t('plan.detail.breadcrumb')}>
      {/* Page header + IQC/OQC legend + month picker */}
      <div className="flex items-end justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold page-title">{t('plan.detail.title')}</h1>
          <div className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            {t('plan.detail.subtitle')}
          </div>
        </div>
        <div className="flex items-end gap-4">
          <div className="flex items-center gap-3 text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            <span className="flex items-center gap-1.5">
              <span style={{ display: 'inline-block', width: 12, height: 9, background: 'var(--accent)', borderRadius: 2 }} />
              IQC
            </span>
            <span className="flex items-center gap-1.5">
              <span style={{ display: 'inline-block', width: 12, height: 9, background: 'var(--success)', borderRadius: 2 }} />
              OQC
            </span>
          </div>
          <div style={{ minWidth: 160 }}>
            <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
              {t('plan.detail.month')}
            </label>
            <MonthPicker
              value={month}
              onChange={setMonth}
              currentValue={months[0].value}
              clearable={false}
              ariaLabel={t('plan.detail.month')}
            />
          </div>
        </div>
      </div>

      {/* KPI strip — one card per vertical, never a blended total */}
      <div className="grid grid-cols-2 gap-4 mb-6" data-testid="plan-kpi-strip">
        <KpiCard vertical="iqc" kpi={iqcKpi} hasData={!!data} card="stat-card-cyan" tone="glow-cyan" color="var(--accent)" />
        <KpiCard vertical="oqc" kpi={oqcKpi} hasData={!!data} card="stat-card-green" tone="glow-green" color="var(--success)" />
      </div>

      {/* Chart */}
      <div className="panel p-5 mb-6">
        <div className="text-xs uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>
          {t('plan.detail.chart_title')}
        </div>
        <div style={{ height: 300 }}>
          {ascending.length > 0 && (
            <ReactECharts option={buildChartOption(ascending)} style={{ height: '100%' }} notMerge />
          )}
        </div>
      </div>

      {/* Per-day list */}
      <div className="panel p-5">
        <div className="flex items-end justify-between gap-4 mb-3 flex-wrap">
          <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            {t('plan.detail.list_title')}
          </div>
          {/* Ngày + một bộ lọc trạng thái cho MỖI vertical: the two lanes are judged separately, so
              "show me the late days" has two different answers and needs two controls. */}
          <div className="flex items-end gap-3 flex-wrap" data-testid="plan-filters">
            <FilterSelect
              label={t('plan.detail.col.date')}
              testId="plan-filter-date"
              value={dayFilter}
              onChange={setDayFilter}
              options={rows.map((r) => ({ value: r.date, label: ddmm(r.date) }))}
              allLabel={t('plan.detail.filter.all')}
            />
            {(['iqc', 'oqc'] as const).map((v) => (
              <FilterSelect
                key={v}
                label={`${t('plan.detail.col.status')} ${v.toUpperCase()}`}
                testId={`plan-filter-status-${v}`}
                value={statusFilter[v]}
                onChange={(next) => setStatusFilter((s) => ({ ...s, [v]: next }))}
                options={STATUS_KEYS.map((k) => ({
                  value: k,
                  label: t(`plan.detail.status.${k}`),
                }))}
                allLabel={t('plan.detail.filter.all')}
                accent={v === 'iqc' ? 'var(--accent)' : 'var(--success)'}
              />
            ))}
          </div>
        </div>
        <div style={{ maxHeight: 520, overflowY: 'auto', overflowX: 'auto' }}>
          <table
            className="detail"
            data-testid="plan-detail-table"
            // `fixed` + the colgroup below is what keeps the IQC and OQC bands the SAME width whatever
            // the notes say. With the default `auto` layout the browser sizes columns from content, so
            // one long note would widen its own band and shrink the other — the two verticals would no
            // longer line up and the table would reflow every time somebody edits a note.
            style={{ tableLayout: 'fixed', minWidth: 1120 }}
          >
            {/* Both bands declare identical widths; the two Ghi chú columns are the ONLY unsized ones,
                so they split whatever is left over equally — mirrored bands by construction. */}
            <colgroup>
              <col style={{ width: 76 }} />
              {(['iqc', 'oqc'] as const).map((v) => (
                <Fragment key={v}>
                  <col style={{ width: 72 }} />
                  <col style={{ width: 72 }} />
                  <col style={{ width: 88 }} />
                  <col style={{ width: 108 }} />
                  <col />
                </Fragment>
              ))}
            </colgroup>
            {/* Two header rows: the grouped band names the vertical (colour-matched to the legend),
                so each Plan/Done/Status trio is read as belonging to IQC or to OQC. */}
            <thead>
              <tr>
                <th rowSpan={2}>{t('plan.detail.col.date')}</th>
                <th className="center" colSpan={5} style={{ color: 'var(--accent)' }}>
                  IQC
                </th>
                <th className="center" colSpan={5} style={{ color: 'var(--success)', ...GROUP_DIVIDER }}>
                  OQC
                </th>
              </tr>
              <tr>
                <th className="center">{t('plan.detail.col.plan')}</th>
                <th className="center">{t('plan.detail.col.done')}</th>
                <th className="center">{t('plan.detail.col.inprogress')}</th>
                <th className="center">{t('plan.detail.col.status')}</th>
                <th>{t('plan.detail.col.note')}</th>
                <th className="center" style={GROUP_DIVIDER}>
                  {t('plan.detail.col.plan')}
                </th>
                <th className="center">{t('plan.detail.col.done')}</th>
                <th className="center">{t('plan.detail.col.inprogress')}</th>
                <th className="center">{t('plan.detail.col.status')}</th>
                <th>{t('plan.detail.col.note')}</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => (
                <tr key={r.date}>
                  <td className="numeric" style={{ fontWeight: 600 }}>
                    {ddmm(r.date)}
                  </td>
                  <LaneCells
                    row={r}
                    vertical="iqc"
                    gate={gates.iqc}
                    onOpenLots={() => setOpenLots({ date: r.date, vertical: 'iqc' })}
                  />
                  <td>
                    <NoteCell
                      date={r.date}
                      vertical="iqc"
                      note={r.iqcNote}
                      onOpen={() => setOpenDay({ date: r.date, vertical: 'iqc' })}
                    />
                  </td>
                  <LaneCells
                    row={r}
                    vertical="oqc"
                    gate={gates.oqc}
                    onOpenLots={() => setOpenLots({ date: r.date, vertical: 'oqc' })}
                  />
                  <td>
                    <NoteCell
                      date={r.date}
                      vertical="oqc"
                      note={r.oqcNote}
                      onOpen={() => setOpenDay({ date: r.date, vertical: 'oqc' })}
                    />
                  </td>
                </tr>
              ))}
              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={11} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                    {/* "không có dữ liệu" và "bộ lọc không khớp" là hai chuyện khác nhau — nói nhầm thì
                        người dùng đi tìm lỗi dữ liệu trong khi chỉ cần bỏ bộ lọc. */}
                    {filtered ? t('plan.detail.filter.empty') : t('plan.detail.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {openDay && (
        <PlanDayModal
          date={openDay.date}
          vertical={openDay.vertical}
          onClose={() => setOpenDay(null)}
        />
      )}
      {openLots && (
        <PlanDayLotsModal
          date={openLots.date}
          vertical={openLots.vertical}
          onClose={() => setOpenLots(null)}
        />
      )}
    </IqcShell>
  );
}

/**
 * One vertical's Plan / Done / Đang đo / Status quartet for a day row. The numbers stay neutral — the
 * chip beside them already states the verdict, so tinting the counts as well says the same thing
 * twice. "Đang đo" is shown because it is an input to the verdict: without it a row can read "Chậm"
 * while the missing lots are in fact on the machine, and the reader cannot tell why.
 */
function LaneCells({
  row,
  vertical,
  gate,
  onOpenLots,
}: {
  row: PlanProgressDay;
  vertical: PlanVertical;
  gate: PlanDateGate;
  onOpenLots: () => void;
}) {
  const { t } = useTranslation();
  const lane = laneOf(row, vertical);
  const s = laneVerdict(vertical, lane.plan, lane.done, lane.inProgress, row.date, gate);
  // A day with nothing planned has no list to show — leave it inert rather than opening an empty modal.
  const openable = lane.plan > 0;
  const hint = t('plan.detail.lots.open', { vertical: vertical.toUpperCase() });
  // The reader's question ("which lô?") can come from any of the quartet, so the three sibling cells
  // open the list too — a mouse convenience only. The keyboard path is the Plan button below, which
  // is the one focusable control; duplicating it on all four would put four identical stops in the
  // tab order for every row.
  const sibling = openable ? { onClick: onOpenLots, style: { cursor: 'pointer' }, title: hint } : {};
  return (
    <>
      <td className="center numeric" style={vertical === 'oqc' ? GROUP_DIVIDER : undefined}>
        {openable ? (
          <button
            type="button"
            data-testid={`plan-lots-${vertical}-${row.date}`}
            onClick={onOpenLots}
            title={hint}
            className="plan-lots-link"
          >
            {lane.plan}
          </button>
        ) : (
          lane.plan
        )}
      </td>
      <td {...sibling} className="center numeric" style={{ fontWeight: 600, ...sibling.style }}>
        {lane.done}
      </td>
      <td {...sibling} className="center numeric" style={{ color: 'var(--muted)', ...sibling.style }}>
        {lane.inProgress}
      </td>
      <td {...sibling} className="center">
        <span className={`chip chip-${s.tone}`}>{t(`plan.detail.status.${s.key}`)}</span>
      </td>
    </>
  );
}

/**
 * One labelled filter dropdown of the day-list toolbar. `accent` tints the label so a status filter
 * is read as belonging to its vertical band — the same cue the column headers use.
 */
function FilterSelect({
  label,
  testId,
  value,
  onChange,
  options,
  allLabel,
  accent,
}: {
  label: string;
  testId: string;
  value: string;
  onChange: (next: string) => void;
  options: { value: string; label: string }[];
  allLabel: string;
  accent?: string;
}) {
  return (
    <div>
      <label
        className="text-xs uppercase tracking-wider block mb-1"
        style={{ color: accent ?? 'var(--muted)' }}
        htmlFor={testId}
      >
        {label}
      </label>
      <select
        id={testId}
        data-testid={testId}
        className="select"
        style={{ minWidth: 130, cursor: 'pointer' }}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value={ALL}>{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * The "Ghi chú" cell — the whole cell is the button that opens the day's note modal. An existing note
 * is shown in full: it wraps onto as many lines as it needs and keeps the line breaks the author typed
 * (`pre-wrap`), so a note is read in the table rather than only in the modal. The pencil marks it as
 * editable — without it a plain sentence in a cell doesn't read as clickable.
 */
function NoteCell({
  date,
  vertical,
  note,
  onOpen,
}: {
  date: string;
  vertical: PlanVertical;
  note: string;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      data-testid={`plan-note-${vertical}-${date}`}
      title={note ? t('plan.detail.col.note_edit') : undefined}
      onClick={onOpen}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 6,
        width: '100%',
        padding: 0,
        textAlign: 'left',
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        color: note ? 'var(--text)' : 'var(--muted)',
        fontSize: 13,
        lineHeight: 1.45,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      }}
    >
      <span style={{ flex: 1 }}>{note || `+ ${t('plan.detail.col.note')}`}</span>
      {note && <PencilIcon />}
    </button>
  );
}

/** Inline so it inherits the cell colour — the project has no icon library. */
function PencilIcon() {
  return (
    <svg
      aria-hidden="true"
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--muted)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0, marginTop: 3 }}
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

/**
 * One vertical's month summary: the headline completion % plus the đạt / đang KT day counts for that
 * vertical alone. The card is titled and colour-keyed to the header legend (IQC accent, OQC success)
 * so the two cards are told apart at a glance.
 */
function KpiCard({
  vertical,
  kpi,
  hasData,
  card,
  tone,
  color,
}: {
  vertical: PlanVertical;
  kpi: PlanKpis;
  hasData: boolean;
  card: string;
  tone: string;
  color: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={`stat-card ${card} p-4`} data-testid={`plan-kpi-${vertical}`}>
      <div className="flex items-center gap-2">
        <span style={{ display: 'inline-block', width: 12, height: 9, background: color, borderRadius: 2 }} />
        <span className="text-sm font-bold tracking-wider" style={{ color }}>
          {vertical.toUpperCase()}
        </span>
        <span className="text-xs uppercase tracking-wider ml-auto" style={{ color: 'var(--muted)' }}>
          {t('plan.detail.kpi.pct')}
        </span>
      </div>
      <div className="flex items-baseline gap-3 mt-1">
        <div className={`numeric text-4xl font-bold ${tone}`}>{hasData ? `${kpi.pct.toFixed(1)}%` : DASH}</div>
        {/* The lot counts the % is Σdone / Σplan of — without them the headline can't be checked. */}
        {hasData && (
          <div className="flex items-baseline gap-1.5" data-testid={`plan-kpi-${vertical}-lots`}>
            <span className="numeric text-xl font-bold">
              {kpi.done}/{kpi.plan}
            </span>
            <span className="text-xs" style={{ color: 'var(--muted)' }}>
              {t('plan.detail.kpi.lots')}
            </span>
          </div>
        )}
      </div>
      {/* Three buckets, not two: "đang KT" is at most today, so folding the past misses into it (as
          the old waiting-bucket did) left a month's worth of shortfalls invisible. Ngày chậm is the
          number a supervisor acts on, so it gets the danger glow — the only red on the card. */}
      <div className="flex items-center gap-5 mt-3">
        <KpiStat label={t('plan.detail.kpi.ok')} value={hasData ? kpi.ok : DASH} tone="glow-green" />
        <KpiStat label={t('plan.detail.kpi.inprogress')} value={hasData ? kpi.inprogress : DASH} tone="glow-yellow" />
        <KpiStat label={t('plan.detail.kpi.late')} value={hasData ? kpi.late : DASH} tone="glow-red" />
      </div>
    </div>
  );
}

function KpiStat({ label, value, tone }: { label: string; value: number | string; tone: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className={`numeric text-xl font-bold ${tone}`}>{value}</span>
      <span className="text-xs" style={{ color: 'var(--muted)' }}>
        {label}
      </span>
    </div>
  );
}
