// ─── Mock API — các ô của Wall (màn chính) + cài đặt Wall đọc ─────────────────
//
// 13 endpoint Wall gọi. Số liệu IQC / OQC / IPQC / Kế hoạch đếm từ cùng bộ phiếu mẫu (data/lots.ts).

import dayjs from 'dayjs';
import type { BtclSummary } from '@/api/btcl/types';
import type { ClaimSummary } from '@/api/claim/types';
import type { DkmtSummary } from '@/api/dkmt/types';
import type { IpqcSummary } from '@/api/ipqc/types';
import type { IqcLotCard, IqcSummary } from '@/api/iqc/types';
import type { MoldEntry, MoldSummary } from '@/api/mold/types';
import type { OqcLotCard, OqcSummary } from '@/api/oqc/types';
import type { PhSummary } from '@/api/ph/types';
import type { PlanProgress } from '@/api/plan/types';
import type { MoldDisplay, QcTarget } from '@/api/settings/types';
import { route } from '../core';
import { IPQC_MACHINES, IQC_COMPONENTS, OQC_PRODUCTS, customerByCode, supplierById } from '../data/master';
import { ipqcLotsOf, iqcLotsOf, oqcLotsOf, samplesOf, statusOfValues, type IqcLot, type OqcLot } from '../data/lots';
import { planDaysOf, planNotes } from '../data/plan';
import { oqcLotNo } from '../data/oqcDetail';
import { currentMonth, hash, iso, today } from '../data/seed';
import { moldSeedsOf, moldStatusOf } from '@/phase2/data/moldSeed';
import { moldRatio, moldsNow, pcsCapOf, pcsUsedOf } from '@/phase2/molds';

const monthParam = (q: URLSearchParams) => q.get('month') || currentMonth();
const pct = (ok: number, ng: number) => (ok + ng === 0 ? 0 : Math.round((ok / (ok + ng)) * 10_000) / 100);

// ─── Cài đặt Wall đọc ────────────────────────────────────────────────────────

export const targets: QcTarget = {
  claimTarget: 0,
  qualityInfoTarget: 2,
  cooperationTarget: 3,
  btclMaxDefectRate: 0.5,
  iqcOkTarget: 99,
  oqcOkTarget: 100,
  ipqcTarget: 99.3,
  claimTargetOp: 'LTE',
  qualityInfoTargetOp: 'LTE',
  cooperationTargetOp: 'LTE',
  btclMaxDefectRateOp: 'LTE',
  iqcOkTargetOp: 'GTE',
  oqcOkTargetOp: 'EQ',
  ipqcTargetOp: 'GTE',
};
export const moldDisplay: MoldDisplay = { tilePriority: 'WARN', showExpiredCard: true };

route('GET', '/settings/targets', () => targets);
route('GET', '/settings/mold-display', () => moldDisplay);

// ─── IQC ─────────────────────────────────────────────────────────────────────

function planTotals(month: string, v: 'iqc' | 'oqc') {
  const days = planDaysOf(month);
  const todayIso = iso(today());
  const plan = days.reduce((s, d) => s + (v === 'iqc' ? d.iqcPlan : d.oqcPlan), 0);
  const toDate = days.filter((d) => d.date <= todayIso);
  const planToDate = toDate.reduce((s, d) => s + (v === 'iqc' ? d.iqcPlan : d.oqcPlan), 0);
  const doneToDate = toDate.reduce((s, d) => s + (v === 'iqc' ? d.iqcDone : d.oqcDone), 0);
  return { plan, waiting: Math.max(0, planToDate - doneToDate) };
}

export function iqcSummary(month: string): IqcSummary {
  const lots = iqcLotsOf(month);
  const ng = lots.filter((l) => l.result === 'ng').length;
  const ok = lots.length - ng;
  const { plan, waiting } = planTotals(month, 'iqc');
  return {
    month,
    plannedCount: plan,
    waitingCount: waiting,
    okCount: ok,
    ngCount: ng,
    partialCount: 0,
    warnCount: lots.filter((l) => l.result === 'warn').length,
    okPercent: pct(ok, ng),
    arrivalOkCount: ok,
    arrivalNgCount: ng,
    arrivalOkPercent: pct(ok, ng),
  };
}

export function iqcLotCard(lot: IqcLot): IqcLotCard {
  const comp = IQC_COMPONENTS.find((c) => c.id === lot.componentId)!;
  const dim = comp.dims[hash(`card|${lot.id}`) % comp.dims.length];
  const values = samplesOf(`iqc|${lot.id}`, dim, 10, lot.result);
  return {
    componentCode: comp.code,
    partName: comp.name,
    supplierCode: supplierById(comp.supplierId).code,
    inspectionDate: lot.date,
    dimensionCode: dim.code,
    dimensionName: dim.name,
    nominal: dim.nominal,
    lsl: dim.lsl,
    usl: dim.usl,
    unit: dim.unit,
    values,
    status: statusOfValues(values, dim),
    componentId: comp.id,
    iqcLotId: lot.id,
  };
}

/** Lô mới nhất + lô có cảnh báo gần nhất (để Wall có cả 2 trạng thái khi demo). */
function latestPicks<T extends { result: string }>(lots: T[], limit: number): T[] {
  const first = lots[0];
  const flagged = lots.slice(1, 60).find((l) => l.result !== 'ok');
  return [first, flagged, ...lots.slice(1)].filter((x, i, a): x is T => !!x && a.indexOf(x) === i).slice(0, limit);
}

route('GET', '/dashboard/iqc/summary', ({ query }) => iqcSummary(monthParam(query)));
route('GET', '/dashboard/iqc/lot-cards', ({ query }) =>
  latestPicks(iqcLotsOf(currentMonth()), Number(query.get('limit') ?? 2)).map(iqcLotCard),
);

// ─── OQC ─────────────────────────────────────────────────────────────────────

export function oqcSummary(month: string): OqcSummary {
  const lots = oqcLotsOf(month);
  const ng = lots.filter((l) => l.result === 'ng').length;
  const ok = lots.length - ng;
  const { plan, waiting } = planTotals(month, 'oqc');
  return {
    month,
    totalLots: lots.length,
    plannedCount: plan,
    waitingCount: waiting,
    okCount: ok,
    ngCount: ng,
    partialCount: 0,
    warnCount: lots.filter((l) => l.result === 'warn').length,
    okPercent: pct(ok, ng),
    ngPercent: ok + ng === 0 ? 0 : Math.round((ng / (ok + ng)) * 10_000) / 100,
  };
}

export function oqcLotCard(lot: OqcLot): OqcLotCard {
  const p = OQC_PRODUCTS.find((x) => x.id === lot.productId)!;
  const dims = p.items.filter((it) => it.dim);
  const item = dims[hash(`card|${lot.id}`) % dims.length];
  const dim = item.dim!;
  const values = samplesOf(`oqc|${lot.id}`, dim, 10, lot.result);
  return {
    componentCode: p.code,
    lotNo: oqcLotNo(lot),
    partName: p.name,
    customerCode: p.customerCode,
    customerName: customerByCode(p.customerCode).name,
    dimensionCode: dim.code,
    groupName: item.group,
    dimensionName: dim.name,
    nominal: dim.nominal,
    lsl: dim.lsl,
    usl: dim.usl,
    unit: dim.unit,
    values,
    status: statusOfValues(values, dim),
    componentId: p.id,
    dimensionId: dim.id,
  };
}

route('GET', '/dashboard/oqc/summary', ({ query }) => oqcSummary(monthParam(query)));
route('GET', '/dashboard/oqc/lot-cards', ({ query }) =>
  latestPicks(oqcLotsOf(currentMonth()), Number(query.get('limit') ?? 2)).map(oqcLotCard),
);

// ─── IPQC ────────────────────────────────────────────────────────────────────

export function ipqcSummary(month: string): IpqcSummary {
  const lots = ipqcLotsOf(month);
  const ng = lots.filter((l) => l.result === 'ng').length;
  const ok = lots.length - ng;
  return {
    month,
    okPercent: ok + ng === 0 ? 0 : ok / (ok + ng),
    okCount: ok,
    warnCount: lots.filter((l) => l.result === 'warn').length,
    ngCount: ng,
    machines: IPQC_MACHINES.map((m) => {
      const done = lots.filter((l) => l.machine === m.id).length;
      return { id: m.id, done, total: done + (hash(`plan|${m.id}|${month}`) % 6) };
    }),
  };
}

route('GET', '/dashboard/ipqc/summary', ({ query }) => ipqcSummary(monthParam(query)));

// ─── Kế hoạch đo (Block 06) ──────────────────────────────────────────────────

export function planProgress(month: string): PlanProgress {
  const todayIso = iso(today());
  return {
    // Mới nhất trước, chỉ tới hôm nay — Wall lấy 2 ngày đầu (hôm nay + hôm qua).
    days: [...planDaysOf(month)].filter((d) => d.date <= todayIso).reverse().map((d) => ({
      ...d,
      statusTone: '',
      statusText: '',
      iqcNote: planNotes.get(`${d.date}|IQC`)?.note ?? '',
      oqcNote: planNotes.get(`${d.date}|OQC`)?.note ?? '',
    })),
  };
}

route('GET', '/dashboard/plan-progress', ({ query }) => planProgress(monthParam(query)));

// ─── Khiếu nại khách hàng (lũy kế năm) ───────────────────────────────────────

route('GET', '/dashboard/complaints/summary', (): ClaimSummary => ({
  year: today().year(),
  totalYear: 3,
  monthCount: 1,
  categories: [
    { category: 'CLAIM', yearCount: 0, targetText: '0 vụ/năm', targetValue: targets.claimTarget, operator: targets.claimTargetOp, status: 'DAT' },
    { category: 'QUALITY_INFO', yearCount: 1, targetText: '2 vụ/năm', targetValue: targets.qualityInfoTarget, operator: targets.qualityInfoTargetOp, status: 'DAT' },
    { category: 'COOPERATION', yearCount: 2, targetText: '3 vụ/năm', targetValue: targets.cooperationTarget, operator: targets.cooperationTargetOp, status: 'TOI_HAN' },
  ],
  activeCustomers: [
    { name: 'KYOCERA', category: 'QUALITY_INFO', count: 1 },
    { name: 'CANON', category: 'COOPERATION', count: 1 },
    { name: 'BROTHER', category: 'COOPERATION', count: 1 },
  ],
}));

// ─── BTCL & TTCL (tháng hiện tại) ────────────────────────────────────────────

route('GET', '/dashboard/btcl/summary', (): BtclSummary => {
  const rows = [
    { category: 'LINH_KIEN' as const, btcl: 1, ttcl: 3 },
    { category: 'THIET_KE' as const, btcl: 0, ttcl: 1 },
    { category: 'SAN_XUAT' as const, btcl: 0, ttcl: 2 },
  ];
  const btcl = rows.reduce((s, r) => s + r.btcl, 0);
  const oqc = oqcLotsOf(currentMonth()).length;
  return {
    // BTCL tháng ÷ số lô OQC (OK + NG) tháng × 100 — đúng công thức của backend.
    ratio: oqc === 0 ? 0 : Math.round((btcl / oqc) * 10_000) / 100,
    rows,
    total: { btcl, ttcl: rows.reduce((s, r) => s + r.ttcl, 0) },
  };
});

// ─── Tuổi thọ khuôn ──────────────────────────────────────────────────────────

/** Linh kiện của khuôn mẫu: chỉ mã mẫu (mã thật SUNPLA có khuôn thật ở phase2/molds.ts). */
export const MOLD_COMPS = IQC_COMPONENTS.filter((c) => moldSeedsOf(c.code).length === 0);

/** ~40 khuôn mẫu: 3 hết hạn, 7 vùng cảnh báo (> 60%, ngưỡng như backend MoldParser), còn lại OK. */
export const MOLDS: MoldEntry[] = Array.from({ length: 40 }, (_, i) => {
  const comp = MOLD_COMPS[i % MOLD_COMPS.length];
  const sup = supplierById(comp.supplierId);
  const target = [500_000, 800_000, 1_000_000][hash(`cap|${i}`) % 3];
  const ratio = i < 3 ? 1.01 + (hash(`r|${i}`) % 6) / 100 : i < 10 ? 0.86 + (hash(`r|${i}`) % 12) / 100 : 0.15 + (hash(`r|${i}`) % 45) / 100;
  const current = Math.round(target * ratio);
  return {
    moldCode: `MD-${comp.code.split('-')[1]}-${String(Math.floor(i / MOLD_COMPS.length) + 1).padStart(2, '0')}`,
    supplier: sup.name,
    supplierCode: sup.code,
    componentCode: null,
    targetShots: target,
    currentShots: current,
    percent: Math.round(ratio * 1000) / 1000,
    status: moldStatusOf(ratio),
  };
});

/** Khuôn thật của mã SUNPLA: đọc thẳng store CWT-CQMS (tự cộng mỗi lô IQC Manager duyệt). PCS = shot × tổng CAV. */
export const realMoldEntries = (): MoldEntry[] =>
  moldsNow().map((m) => {
    const ratio = moldRatio(m);
    return {
      moldCode: m.moldCode,
      supplier: supplierById(6).name,
      supplierCode: m.supplierCode,
      componentCode: null,
      targetShots: pcsCapOf(m),
      currentShots: pcsUsedOf(m),
      percent: Math.round(ratio * 1000) / 1000,
      status: moldStatusOf(ratio),
    };
  });

route('GET', '/dashboard/molds/lifecycle', (): MoldSummary => {
  const all = [...realMoldEntries(), ...MOLDS];
  return {
  totalActive: all.filter((m) => m.status === 'OK').length,
  totalWarning: all.filter((m) => m.status === 'WARN').length,
  totalExpired: all.filter((m) => m.status === 'EXPIRED').length,
  molds: all,
  topExpiring: [...all]
    .filter((m) => m.status !== 'EXPIRED')
    .sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0))
    .slice(0, 5)
    .map((m) => ({ moldCode: m.moldCode, percent: m.percent, estimateExpireDate: null })),
  };
});

// ─── Môi trường (ĐKMT) + PH ──────────────────────────────────────────────────

route('GET', '/dashboard/dkmt/summary', (): DkmtSummary => {
  const m = today().month() + 1;
  return {
    season: m >= 11 || m <= 3 ? 'COLD' : 'HOT',
    condensation: 'OK',
    sensors: [
      { id: 'nm1-t1-mai', name: 'Mài', factory: 'NM1', floor: 'T1', temp: 24.6, humidity: 52, alert: false },
      { id: 'nm1-t1-jam', name: 'JAM', factory: 'NM1', floor: 'T1', temp: 25.1, humidity: 55, alert: false },
      { id: 'nm1-t2-quan', name: 'Quấn dây', factory: 'NM1', floor: 'T2', temp: 23.8, humidity: 49, alert: false },
      { id: 'nm1-t2-lr', name: 'Lắp ráp', factory: 'NM1', floor: 'T2', temp: 24.2, humidity: 51, alert: false },
      { id: 'cau-1', name: 'Cầu nối 1', factory: 'Cầu nối', floor: 'T2', temp: 26.9, humidity: 68, alert: true },
      { id: 'cau-2', name: 'Cầu nối 2', factory: 'Cầu nối', floor: 'T2', temp: 26.1, humidity: 61, alert: false },
      { id: 'nm2-t2-kt', name: 'Kiểm tra', factory: 'NM2', floor: 'T2', temp: 24.0, humidity: 50, alert: false },
      { id: 'nm2-t2-dg', name: 'Đóng gói', factory: 'NM2', floor: 'T2', temp: 24.4, humidity: 53, alert: false },
    ],
  };
});

route('GET', '/dashboard/ph/summary', (): PhSummary => ({
  readAt: dayjs().subtract(12, 'minute').toISOString(),
  phStpValue: 7.2,
  stpAlert: false,
  stpRange: '5-9',
  phWwtpValue: 7.6,
  wwtpAlert: false,
  wwtpRange: '6-8.5',
}));
