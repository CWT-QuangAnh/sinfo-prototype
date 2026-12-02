// ─── Dữ liệu mẫu — kế hoạch đo theo ngày (Block 06) ──────────────────────────
//
// "Đã đo" mỗi ngày = đúng số phiếu IQC / OQC của ngày đó (lots.ts). Kế hoạch = đã đo + phần thiếu:
// vài ngày cố định bị thiếu (→ "Chậm"), hôm nay còn lô đang đo / chưa đo, ngày tương lai chỉ có kế hoạch.

import { iqcLotsOf, oqcLotsOf } from './lots';
import { hash, iso, isKnownMonth, today, workDaysOfMonth } from './seed';

export interface PlanDay {
  date: string;
  iqcPlan: number;
  iqcDone: number;
  iqcInProgress: number;
  oqcPlan: number;
  oqcDone: number;
  oqcInProgress: number;
}

/** Ghi chú QC theo ngày (sửa được trong phiên demo). Khoá "YYYY-MM-DD|IQC". */
export const planNotes = new Map<string, { note: string; updatedBy: string; updatedAt: string }>();

function countBy(dates: string[]) {
  return dates.reduce((m, d) => m.set(d, (m.get(d) ?? 0) + 1), new Map<string, number>());
}

/** Ngày cũ → mới. */
export function planDaysOf(month: string): PlanDay[] {
  if (!isKnownMonth(month)) return [];
  const todayIso = iso(today());
  const iqc = countBy(iqcLotsOf(month).map((l) => l.date));
  const oqc = countBy(oqcLotsOf(month).map((l) => l.date));
  const days = workDaysOfMonth(month);
  const past = days.filter((d) => d < todayIso);
  return days.map((date, i) => {
    if (date > todayIso) {
      return { date, iqcPlan: 48 + (hash(`p|iqc|${date}`) % 8), iqcDone: 0, iqcInProgress: 0, oqcPlan: 21 + (hash(`p|oqc|${date}`) % 4), oqcDone: 0, oqcInProgress: 0 };
    }
    const iqcDone = iqc.get(date) ?? 0;
    const oqcDone = oqc.get(date) ?? 0;
    if (date === todayIso) {
      return { date, iqcPlan: iqcDone + 6 + 22, iqcDone, iqcInProgress: 6, oqcPlan: oqcDone + 4 + 9, oqcDone, oqcInProgress: 4 };
    }
    const iqcLate = i % 9 === 5 ? 1 + (hash(`l|iqc|${date}`) % 3) : 0;
    // OQC: ngày có kế hoạch ngay trước hôm nay còn thiếu 2 lô (OQC được trễ 1 ngày → vẫn "Đang KT").
    const oqcShort = date === past[past.length - 1] ? 2 : i % 13 === 7 ? 1 : 0;
    return { date, iqcPlan: iqcDone + iqcLate, iqcDone, iqcInProgress: 0, oqcPlan: oqcDone + oqcShort, oqcDone, oqcInProgress: 0 };
  });
}
