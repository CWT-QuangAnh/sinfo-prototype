import type { Tone } from '@/features/wall/blocks/primitives';
import type { PlanVertical } from '@/api/plan/types';

/** The per-day plan/done/in-progress numbers the plan screens reason about (one row of the table). */
export interface PlanDayNumbers {
  /** ISO "YYYY-MM-DD" — the verdict needs to know whether the day is today or already past. */
  date: string;
  iqcPlan: number;
  iqcDone: number;
  iqcInProgress: number;
  oqcPlan: number;
  oqcDone: number;
  oqcInProgress: number;
}

/** The two verticals the plan feed tracks. Declared with the feed it comes from (api/plan/types) and
 *  re-exported here so the existing status/KPI callers keep one import. */
export type { PlanVertical } from '@/api/plan/types';

/** i18n token for a status chip — drives both the chip colour and its label. */
export type PlanStatusKey = 'ok' | 'notstarted' | 'inprogress' | 'late' | 'none';

/** One vertical's plan/done/in-progress triple out of a day row. */
export function laneOf(
  r: PlanDayNumbers,
  v: PlanVertical,
): { plan: number; done: number; inProgress: number } {
  return v === 'iqc'
    ? { plan: r.iqcPlan, done: r.iqcDone, inProgress: r.iqcInProgress }
    : { plan: r.oqcPlan, done: r.oqcDone, inProgress: r.oqcInProgress };
}

/** Lots still untouched: planned, neither measured nor under inspection. Never negative — a day that
 *  overshot its plan has nothing outstanding, and a negative would flip the comparisons below. */
export function remainingOf(plan: number, done: number, inProgress: number): number {
  return Math.max(0, plan - done - inProgress);
}

/** Local calendar day as ISO "YYYY-MM-DD". Deliberately NOT toISOString(): that converts to UTC and
 *  would shift the day either side of midnight, judging the wrong row. Row dates are the backend's
 *  LocalDate, i.e. already local calendar days. Exported because the wall tile badges "HÔM NAY". */
export function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** PLANNED days a vertical may stay "Đang KT" before a shortfall counts as a miss. OQC judges a
 *  shipment the morning after it goes out, so yesterday's shortfall is normal lag, not a late day.
 *  IQC records its result the same day, so any past shortfall there is a real miss. */
const GRACE_PLANNED_DAYS: Record<PlanVertical, number> = { iqc: 0, oqc: 1 };

/** The date gate for ONE vertical over one month's feed — the part of the verdict that depends on
 *  the whole feed rather than on the row being judged, so it is built once and handed to every row. */
export interface PlanDateGate {
  /** Local calendar today, ISO. Nothing from this day on can be late. */
  today: string;
  /** Oldest day still read as "Đang KT"; anything older is "Chậm". */
  graceFrom: string;
}

/**
 * Builds the gate. The grace is counted in days that actually HAD a plan, not in calendar days: a
 * Sunday with nothing planned gives nobody a chance to finish Saturday's lots, so it must not spend
 * OQC's grace — after a weekend, Saturday still reads "Đang KT" on Monday. Reading the grace day off
 * the feed also removes date arithmetic, so a month boundary (01/07 → 30/06) needs no special case.
 *
 * `days` may arrive in any order and may include today; only past planned days count. With fewer
 * past planned days than the grace allows, the oldest one wins — and with none at all the cutoff is
 * today, so an empty feed never retro-excuses a day.
 */
export function planDateGate(
  days: PlanDayNumbers[],
  v: PlanVertical,
  today: Date = new Date(),
): PlanDateGate {
  const todayIso = isoDay(today);
  const grace = GRACE_PLANNED_DAYS[v];
  if (grace === 0) return { today: todayIso, graceFrom: todayIso };
  const plannedPast = days
    .filter((r) => r.date < todayIso && laneOf(r, v).plan > 0)
    .map((r) => r.date)
    .sort()
    .reverse();
  return { today: todayIso, graceFrom: plannedPast[Math.min(grace, plannedPast.length) - 1] ?? todayIso };
}

/**
 * Status of ONE vertical for a day. IQC and OQC are judged separately on purpose: a combined verdict
 * marks a day where OQC finished 8/8 as behind merely because IQC has not started.
 *
 *   nothing planned                → gray      "—"        (none)  ← idle vertical, NOT "Đạt"
 *   nothing outstanding, none đang đo → green   "Đạt"      (ok)
 *   nothing outstanding, some đang đo → pending "Đang KT"  (inprogress)
 *   OQC today, nothing started yet → gray      "Chưa KT"  (notstarted)
 *   short, within the grace        → pending   "Đang KT"  (inprogress)
 *   short, and the grace expired   → red       "Chậm"     (late)
 *
 * A lot under inspection ("Đang Ktra") counts toward completion — once it is on the machine it is no
 * longer outstanding work, so `remaining` subtracts inProgress too — but it does NOT make the day
 * "Đạt": a lane with 8 lots still đang đo has no verdict yet, and a green "Đạt" beside a non-zero
 * "Đang" column reads as a finished day. Those days stay "Đang KT" until the verdicts land.
 *
 * The date gate is what separates "still working on it" from "missed it" — the previous rule reported
 * every shortfall as in-progress forever, so a day three weeks stale still read as if measurement
 * were under way. The two things that treat OQC differently — its grace day and the "Chưa KT" label —
 * are both about WHEN work is recorded, not about a different set of statuses.
 *
 * "Chưa KT" is OQC-only by request, and covers today onward: nothing measured AND nothing queued, so
 * calling it "Đang KT" would claim work is under way that nobody has started. One queued lot is
 * enough to flip it — đang đo IS activity.
 */
export function laneVerdict(
  v: PlanVertical,
  plan: number,
  done: number,
  inProgress: number,
  isoDate: string,
  gate: PlanDateGate,
): { tone: Tone; key: PlanStatusKey } {
  if (plan === 0) return { tone: 'gray', key: 'none' };
  if (remainingOf(plan, done, inProgress) === 0) {
    return inProgress > 0 ? { tone: 'pending', key: 'inprogress' } : { tone: 'green', key: 'ok' };
  }
  if (v === 'oqc' && isoDate >= gate.today && done === 0 && inProgress === 0) {
    return { tone: 'gray', key: 'notstarted' };
  }
  return isoDate >= gate.graceFrom
    ? { tone: 'pending', key: 'inprogress' }
    : { tone: 'red', key: 'late' };
}

/** KPI card totals for one vertical over a month. */
export interface PlanKpis {
  /** Completion of this vertical: Σdone / Σplan as a percentage (0 when nothing is planned). */
  pct: number;
  /** Σdone and Σplan lots behind `pct` — shown beside it so the % is traceable to real lot counts. */
  done: number;
  plan: number;
  /** Days that met plan ("Đạt"). */
  ok: number;
  /** Still short but not yet late — every day the chips call "Đang KT" or "Chưa KT". Both belong
   *  here rather than in `late`, or the card would contradict the rows it summarises. */
  inprogress: number;
  /** Past days still short ("Chậm") — the number a supervisor acts on. */
  late: number;
}

/**
 * Month aggregation for ONE vertical — the KPI strip shows one card per vertical. Takes `today` for
 * the same gate the table chips use, so a card can never contradict the row it came from.
 *
 * `late` is its own bucket rather than folded into `inprogress`: a missed day and a day still being
 * measured call for different action, and merging them hides the misses. 'none' (nothing planned)
 * counts toward no bucket — an idle day was never a target, so it is neither achieved nor outstanding.
 */
export function planKpis(days: PlanDayNumbers[], v: PlanVertical, today: Date = new Date()): PlanKpis {
  const totals = days.reduce(
    (a, r) => {
      const lane = laneOf(r, v);
      return { plan: a.plan + lane.plan, done: a.done + lane.done };
    },
    { plan: 0, done: 0 },
  );
  const pct = totals.plan ? (totals.done / totals.plan) * 100 : 0;
  const gate = planDateGate(days, v, today);
  let ok = 0;
  let inprogress = 0;
  let late = 0;
  for (const r of days) {
    const lane = laneOf(r, v);
    const key = laneVerdict(v, lane.plan, lane.done, lane.inProgress, r.date, gate).key;
    if (key === 'ok') ok += 1;
    else if (key === 'inprogress' || key === 'notstarted') inprogress += 1;
    else if (key === 'late') late += 1;
  }
  return { pct, done: totals.done, plan: totals.plan, ok, inprogress, late };
}
