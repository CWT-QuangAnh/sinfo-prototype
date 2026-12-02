import type { TFunction } from 'i18next';
import type { PlanProgress } from '@/api/plan/types';
import {
  isoDay,
  laneVerdict,
  planDateGate,
  type PlanDateGate,
  type PlanStatusKey,
  type PlanVertical,
} from '@/pages/plan/planStatus';
import type { PlanData, PlanLane } from './BlockPlan';

/** ISO "2026-06-05" → "05/06" for the compact Block-06 date column. */
function ddmm(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** Two days, not four: each day now carries four numbers plus a stacked bar per lane, and the tile is
 *  only 379px wide. At four days the digits drop to ~23px and the two bar segments stop being tellable
 *  apart on a line-side TV — the whole point of showing đang đo. */
const WALL_PLAN_DAYS = 2;

function isSunday(iso: string): boolean {
  return new Date(`${iso}T00:00:00`).getDay() === 0;
}

/** Ngày không có gì để kể: không kế hoạch, không đo, không có lô nào đang trên máy — cả hai vertical. */
function isIdle(d: PlanProgress['days'][number]): boolean {
  return (
    d.iqcPlan === 0 && d.iqcDone === 0 && d.iqcInProgress === 0 &&
    d.oqcPlan === 0 && d.oqcDone === 0 && d.oqcInProgress === 0
  );
}

/** Chủ nhật nhà máy thường không đo, nên một chủ nhật rỗng chỉ chiếm mất một nửa tile bằng 0/0/0/0 —
 *  bỏ nó ra để tile dành chỗ cho một ngày làm việc thật. Nhưng nhà máy CÓ đi làm bù vào một số chủ
 *  nhật: chủ nhật nào có số liệu thì vẫn hiển thị, nếu không thì công đo của ngày đó biến mất khỏi
 *  wall. Nói cách khác: ẩn vì RỖNG, không phải vì là chủ nhật. */
function hiddenOnWall(d: PlanProgress['days'][number]): boolean {
  return isSunday(d.date) && isIdle(d);
}

const STATUS_KEY: Record<PlanStatusKey, string> = {
  ok: 'wall.plan.status_ok',
  notstarted: 'wall.plan.status_notstarted',
  inprogress: 'wall.plan.status_inprogress',
  late: 'wall.plan.status_late',
  none: 'wall.plan.status_none',
};

/** The API's `statusTone`/`statusText` is one combined IQC+OQC verdict per day, which marks a
 *  finished OQC behind whenever IQC lags. The tile shows the verticals separately, so each lane's
 *  status is recomputed from its own numbers through the same laneVerdict gate the detail screen
 *  uses — so the tile and the detail screen never disagree about a day. */
function toLane(
  v: PlanVertical,
  plan: number,
  done: number,
  inProgress: number,
  iso: string,
  t: TFunction,
  gate: PlanDateGate,
): PlanLane {
  const status = laneVerdict(v, plan, done, inProgress, iso, gate);
  return { plan, done, inProgress, status: { tone: status.tone, text: t(STATUS_KEY[status.key]) } };
}

/** PlanProgress (API) → PlanData (BlockPlan view-model). View-model shaping lives in the mapper.
 *  `today` is injectable so a test can pin the late/in-progress gate instead of depending on the clock. */
export function toPlanData(p: PlanProgress, t: TFunction, today: Date = new Date()): PlanData {
  const todayIso = isoDay(today);
  // Built from the WHOLE feed, before the 2-day slice: OQC's grace day is the last day that had a
  // plan, and that day is often already off the tile (a Monday's grace day is the Saturday).
  const gates = { iqc: planDateGate(p.days, 'iqc', today), oqc: planDateGate(p.days, 'oqc', today) };
  return {
    days: p.days
      .filter((d) => !hiddenOnWall(d))
      .slice(0, WALL_PLAN_DAYS)
      .map((d) => ({
        date: ddmm(d.date),
        isToday: d.date === todayIso,
        iqc: toLane('iqc', d.iqcPlan, d.iqcDone, d.iqcInProgress, d.date, t, gates.iqc),
        oqc: toLane('oqc', d.oqcPlan, d.oqcDone, d.oqcInProgress, d.date, t, gates.oqc),
      })),
  };
}
