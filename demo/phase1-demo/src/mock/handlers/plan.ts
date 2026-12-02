// ─── Mock API — Kế hoạch đo (Block 06): danh sách lô theo ngày + ghi chú QC ──
//
// Danh sách lô của 1 ô ngày khớp đúng số Plan của ngày đó (như backend): lô đã đo = phiếu IQC / OQC
// thật của ngày (OK / NG), cộng thêm CHECKING (đang đo) và PENDING (chưa đo) cho phần còn lại.

import dayjs from 'dayjs';
import type { PlanDayLot, PlanDayLots, PlanDayNote } from '@/api/plan/types';
import { fail, ok, route } from '../core';
import { IQC_COMPONENTS, OQC_PRODUCTS, supplierById, type IqcComponent, type OqcProduct } from '../data/master';
import { iqcLotsOf, oqcLotsOf, type LotResult } from '../data/lots';
import { planDaysOf, planNotes } from '../data/plan';
import { hash } from '../data/seed';
import { demoUsername } from '../data/session';

type Vertical = 'IQC' | 'OQC';

const verticalOf = (q: URLSearchParams): Vertical | null => {
  const v = (q.get('vertical') ?? '').toUpperCase();
  return v === 'IQC' || v === 'OQC' ? v : null;
};

const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && dayjs(s).isValid();

/** Phiếu đã đo: △ vẫn là OK trên sổ kế hoạch (chỉ NG mới ghi NG). */
const verdict = (r: LotResult): PlanDayLot['status'] => (r === 'ng' ? 'NG' : 'OK');

/** Số lượng lô tiền định (IQC 500…5000, OQC 200…1200, làm tròn chục). */
const qtyOf = (seed: string, min: number, span: number) => min + (hash(seed) % (span / 10)) * 10;

function iqcRow(comp: IqcComponent, date: string, n: number, status: PlanDayLot['status']): PlanDayLot {
  return {
    code: comp.code,
    code2: null,
    name: comp.name,
    partner: supplierById(comp.supplierId).name,
    ref: `ID${dayjs(date).format('YYMMDD')}-${String(n).padStart(3, '0')}`,
    qty: qtyOf(`q|iqc|${date}|${n}`, 500, 4500),
    status,
  };
}

function oqcRow(p: OqcProduct, line: string, date: string, n: number, status: PlanDayLot['status']): PlanDayLot {
  return {
    code: p.code,
    code2: p.model,
    name: p.customerPartNo,
    partner: p.customerCode,
    ref: line,
    qty: qtyOf(`q|oqc|${date}|${n}`, 200, 1000),
    status,
  };
}

function dayLots(date: string, vertical: Vertical): PlanDayLot[] {
  const month = date.slice(0, 7);
  const day = planDaysOf(month).find((d) => d.date === date);
  if (!day) return []; // Chủ nhật / tháng tương lai xa: không có kế hoạch
  const plan = vertical === 'IQC' ? day.iqcPlan : day.oqcPlan;
  const inProgress = vertical === 'IQC' ? day.iqcInProgress : day.oqcInProgress;

  const rows: PlanDayLot[] = [];
  if (vertical === 'IQC') {
    // lots.ts trả mới nhất trước → đảo lại cho đúng thứ tự STT trong ngày
    const done = iqcLotsOf(month).filter((l) => l.date === date).reverse();
    done.forEach((l) => rows.push(iqcRow(IQC_COMPONENTS.find((c) => c.id === l.componentId)!, date, rows.length + 1, verdict(l.result))));
    while (rows.length < plan) {
      const n = rows.length + 1;
      const comp = IQC_COMPONENTS[hash(`rest|iqc|${date}|${n}`) % IQC_COMPONENTS.length];
      rows.push(iqcRow(comp, date, n, rows.length - done.length < inProgress ? 'CHECKING' : 'PENDING'));
    }
  } else {
    const done = oqcLotsOf(month).filter((l) => l.date === date).reverse();
    done.forEach((l) => rows.push(oqcRow(OQC_PRODUCTS.find((p) => p.id === l.productId)!, l.line, date, rows.length + 1, verdict(l.result))));
    while (rows.length < plan) {
      const n = rows.length + 1;
      const p = OQC_PRODUCTS[hash(`rest|oqc|${date}|${n}`) % OQC_PRODUCTS.length];
      rows.push(oqcRow(p, `L${(n % 3) + 1}`, date, n, rows.length - done.length < inProgress ? 'CHECKING' : 'PENDING'));
    }
  }
  return rows;
}

route('GET', '/dashboard/plan-progress/day-lots', ({ query }) => {
  const date = query.get('date') ?? '';
  const vertical = verticalOf(query);
  if (!isIsoDate(date) || !vertical) return fail(400, 'VALIDATION_ERROR', 'Thiếu hoặc sai tham số date / vertical');
  const out: PlanDayLots = { date, vertical, lots: dayLots(date, vertical) };
  return ok(out);
});

// ─── Ghi chú QC theo ngày (mỗi vertical 1 ghi chú) ───────────────────────────

function noteOf(date: string, vertical: Vertical): PlanDayNote {
  const n = planNotes.get(`${date}|${vertical}`);
  return { date, vertical, note: n?.note ?? '', updatedBy: n?.updatedBy ?? null, updatedAt: n?.updatedAt ?? null };
}

route('GET', '/plan/days/:date/note', ({ params, query }) => {
  const vertical = verticalOf(query);
  if (!isIsoDate(params.date) || !vertical) return fail(400, 'VALIDATION_ERROR', 'Thiếu hoặc sai tham số date / vertical');
  return ok(noteOf(params.date, vertical));
});

route('PUT', '/plan/days/:date/note', ({ params, query, body }) => {
  const vertical = verticalOf(query);
  if (!isIsoDate(params.date) || !vertical) return fail(400, 'VALIDATION_ERROR', 'Thiếu hoặc sai tham số date / vertical');
  const note = String((body as { note?: unknown } | null)?.note ?? '').trim();
  if (note.length > 2000) return fail(400, 'VALIDATION_ERROR', 'Ghi chú tối đa 2000 ký tự');
  // Như backend: ghi chú rỗng = xoá dòng (ngày đó coi như không có ghi chú)
  if (!note) {
    planNotes.delete(`${params.date}|${vertical}`);
    return ok(noteOf(params.date, vertical));
  }
  // Ghi đè vào Map dùng chung → cột "Ghi chú" của /dashboard/plan-progress cập nhật theo
  planNotes.set(`${params.date}|${vertical}`, { note, updatedBy: demoUsername(), updatedAt: new Date().toISOString() });
  return ok(noteOf(params.date, vertical));
});
