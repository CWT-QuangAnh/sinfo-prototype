// ─── Phase 2 → Phase 1: phiếu Manager duyệt xong thành một lô trong màn Phase 1 ──
//
// Lô mới thuộc tháng hiện tại (dải id 90000+), đứng đầu danh sách IQC / OQC / IPQC và được Wall / KPI / Kế hoạch
// đo đếm như mọi lô khác. Màn chi tiết Phase 1 hiện đúng số đo, người đo, số lô của phiếu (PHASE2_LOTS).

import dayjs from 'dayjs';
import { addPhase2Lot, nextPhase2LotId, type Phase2LotData } from '@/mock/data/lots';
import type { IpqcMachineId } from '@/mock/data/master';
import { DEMO_USERS } from '@/mock/handlers/auth';
import { sheetVerdicts } from './logic';
import type { P2Product, P2Sheet } from './types';

const nameOf = (u: string) => DEMO_USERS[u]?.fullName ?? u;

/** Mã thêm mới trên CWT-CQMS (phase1.kind = none) không có trong Dashboard → không đẩy, trả undefined. */
export function pushToPhase1(sheet: P2Sheet, product: P2Product): number | undefined {
  if (product.phase1.kind === 'none') return undefined;
  const date = dayjs().format('YYYY-MM-DD');
  const month = date.slice(0, 7);
  const id = nextPhase2LotId(month);
  const v = sheetVerdicts(product, sheet);
  const result = v.overall === 'ng' ? 'ng' : v.overall === 'warn' ? 'warn' : 'ok';
  const approver = sheet.approvals.filter((a) => a.action === 'approve').at(-1)?.by ?? '';
  const data: Phase2LotData = {
    sheetId: sheet.id,
    sheetCode: sheet.code,
    lotNo: sheet.lotNo,
    qty: sheet.qty,
    inspector: nameOf(sheet.assignee),
    approver: nameOf(approver),
    // Phase 1 tra số đo theo `no` (vị trí bản vẽ / seq / thứ tự hạng mục).
    values: Object.fromEntries(product.items.map((it) => [it.no, sheet.values[it.key] ?? []])),
    items: product.items.map(({ key, no, name, spec, tool, kind, nominal, lsl, usl, unit }) => ({ key, no, name, spec, tool, kind, nominal, lsl, usl, unit })),
    cavs: sheet.cavs,
    cavMissing: sheet.cavMissing ? { cavs: sheet.cavMissing.cavs, stopped: sheet.cavMissing.stopped, reason: sheet.cavMissing.reason } : null,
  };
  const seq = id % 100_000;
  const ph = product.phase1;
  if (ph.kind === 'iqc') {
    addPhase2Lot('iqc', { id, seq, componentId: ph.componentId, date, result, warnCount: v.warnItems.length, ngCount: v.ngItems.length }, data);
  } else if (ph.kind === 'oqc') {
    addPhase2Lot('oqc', { id, seq, productId: ph.productId, line: 'L1', date, result, warnCount: v.warnItems.length, ngCount: v.ngItems.length }, data);
  } else if (ph.kind === 'ipqc') {
    const hour = new Date().getHours();
    addPhase2Lot(
      'ipqc',
      { id, seq, machine: ph.machine as IpqcMachineId, date, shift: hour < 14 ? 1 : hour < 22 ? 2 : 3, result, warnCount: v.warnItems.length },
      { ...data, sku: ph.sku, model: ph.model },
    );
  }
  return id;
}
