// ─── Mock API — OQC: danh sách đo, phiếu, SPC, feed đo mới nhất, xuất phiếu ──
//
// Số phiếu / kết quả lấy từ `oqcLotsOf` (cùng nguồn với Wall). Giá trị đo từ data/oqcDetail.ts nên
// phiếu, SPC, xu hướng và feed đều ra cùng con số.

import type { OqcComponentOption } from '@/api/oqc/components';
import type { OqcRecentMeasurement } from '@/api/oqc/measurements';
import type { OqcProductOption } from '@/api/oqc/products';
import type { OqcSpcDimension, OqcSpcSeries } from '@/api/oqc/spc';
import type { MeasurementTrend } from '@/api/oqc/trend';
import type { OqcLotResult } from '@/api/oqc/types';
import { fail, paged, route } from '../core';
import { CUSTOMERS, OQC_PRODUCTS, type OqcItem, type OqcProduct } from '../data/master';
import { oqcLotsOf, type OqcLot } from '../data/lots';
import { currentMonth, judge } from '../data/seed';
import { csvBlob, monthsBetween, spcStats } from '../data/detailShared';
import {
  dimSamples,
  inspectionItems,
  oqcLotById,
  oqcLotDetail,
  oqcLotNo,
  oqcLotSummary,
  oqcLotsBetween,
  productOf,
  verdictSymbol,
} from '../data/oqcDetail';

const norm = (s: string) => s.replace(/[-\s]/g, '').toLowerCase();

// ─── Danh mục: sản phẩm (bộ lọc danh sách) + linh kiện có lô (bộ chọn SPC) ──

route('GET', '/oqc/products', (): OqcProductOption[] =>
  OQC_PRODUCTS.map((p) => ({ componentCode: p.code, customerPartCode: p.customerPartNo, model: p.model })),
);

route('GET', '/oqc/components', (): OqcComponentOption[] =>
  OQC_PRODUCTS.map((p) => ({ id: p.id, code: p.code, nameVi: p.name, customerPartNo: p.customerPartNo, partNo: p.customerPartNo })),
);

// ─── Danh sách đo ────────────────────────────────────────────────────────────

route('GET', '/oqc/lots', ({ query }) => {
  const componentId = Number(query.get('componentId') ?? 0);
  const partNo = query.get('partNo');
  const model = query.get('model');
  const customerId = Number(query.get('customerId') ?? 0);
  const customer = CUSTOMERS.find((c) => c.id === customerId);
  const result = query.get('result') as OqcLotResult | null;
  const rows = oqcLotsBetween(query.get('from'), query.get('to'))
    .filter((l) => {
      const p = productOf(l);
      if (componentId && p.id !== componentId) return false;
      if (partNo && norm(p.customerPartNo) !== norm(partNo)) return false;
      if (model && p.model !== model) return false;
      if (customerId && p.customerCode !== customer?.code) return false;
      // ok = trạng thái OK (gồm lô △), ng = NG, warn = có △ (warnCount > 0) — như backend.
      if (result === 'ok') return l.result !== 'ng';
      if (result === 'ng') return l.result === 'ng';
      if (result === 'warn') return l.result === 'warn';
      return true;
    });
  // Cắt trang trước rồi mới dựng dòng (đỡ sinh giá trị đo cho cả năm).
  const page = paged(rows, query);
  return page.kind === 'data' ? { ...page, data: (page.data as OqcLot[]).map(oqcLotSummary) } : page;
});

route('GET', '/oqc/lots/:id', ({ params }) => {
  const lot = oqcLotById(Number(params.id));
  return lot ? oqcLotDetail(lot) : fail(404, 'NOT_FOUND', 'Không tìm thấy phiếu OQC');
});

// ─── Xuất phiếu (CSV thay cho Excel ở bản demo) ──────────────────────────────

route('GET', '/oqc/lots/:id/export', ({ params }) => {
  const lot = oqcLotById(Number(params.id));
  if (!lot) return fail(404, 'NOT_FOUND', 'Không tìm thấy phiếu OQC');
  const d = oqcLotDetail(lot);
  const rows: (string | number | null)[][] = [
    ['PHIẾU KIỂM TRA XUẤT HÀNG (OQC)'],
    ['Số lô', d.lotNo, 'Mã linh kiện', d.componentCode, 'Mã KH', d.customerPartNo],
    ['Model', d.modelNo, 'Khách hàng', d.customerCode, 'Ngày đo', d.inspectionDate],
    ['Số lượng', d.quantityTotal, 'Người kiểm', d.inspectorName, 'Người duyệt', d.approverName],
    ['Kết quả', d.status, 'Sát NG', d.warnCount],
    [],
    ['No.', 'Nhóm', 'Hạng mục', 'Quy cách', 'Phương pháp', 'NO.1', 'NO.2', 'NO.3', 'NO.4', 'NO.5', 'Đánh giá'],
    ...d.inspectionItems.map((it) => [
      it.seq,
      it.groupName,
      it.itemName,
      it.specRaw,
      it.method,
      ...it.samples.map((s) => s.value ?? s.valueText),
      it.verdictSymbol,
    ]),
  ];
  return { kind: 'blob', blob: csvBlob(rows), filename: `OQC_${d.lotNo}.csv` };
});

// ─── SPC ─────────────────────────────────────────────────────────────────────

function findDim(componentId: number, dimensionId: number): { p: OqcProduct; item: OqcItem } | null {
  const p = OQC_PRODUCTS.find((x) => x.id === componentId);
  const item = p?.items.find((it) => it.dim?.id === dimensionId);
  return p && item ? { p, item } : null;
}

/** Khoảng SPC: from/to tường minh; scope=all → 12 tháng; không gì → tháng hiện tại (như backend). */
function spcWindow(q: URLSearchParams): { from: string | null; to: string | null } {
  if (q.get('from') || q.get('to')) return { from: q.get('from'), to: q.get('to') };
  if (q.get('scope') === 'all') return { from: null, to: null };
  return { from: `${currentMonth()}-01`, to: null };
}

/** Lô của 1 mã trong khoảng, CŨ nhất trước. */
function lotsOfProduct(productId: number, from: string | null, to: string | null): OqcLot[] {
  return oqcLotsBetween(from, to)
    .filter((l) => l.productId === productId)
    .reverse();
}

route('GET', '/oqc/components/:id/dimensions', ({ params }): OqcSpcDimension[] => {
  const p = OQC_PRODUCTS.find((x) => x.id === Number(params.id));
  return (p?.items ?? [])
    .filter((it) => it.dim)
    .map((it) => ({
      dimensionId: it.dim!.id,
      dimensionCode: it.dim!.name,
      nominal: it.dim!.nominal,
      toleranceMin: it.dim!.lsl,
      toleranceMax: it.dim!.usl,
      unit: it.dim!.unit,
    }));
});

route('GET', '/oqc/components/:cid/dimensions/:did/spc', ({ params, query }) => {
  const hit = findDim(Number(params.cid), Number(params.did));
  if (!hit) return fail(404, 'NOT_FOUND', 'Không tìm thấy hạng mục đo');
  const { from, to } = spcWindow(query);
  const dim = hit.item.dim!;
  const values = lotsOfProduct(hit.p.id, from, to).flatMap((l) => dimSamples(l, hit.item));
  return spcStats(values, dim.lsl, dim.usl, Number(query.get('bins') ?? 9));
});

route('GET', '/oqc/components/:cid/dimensions/:did/spc/series', ({ params, query }): OqcSpcSeries | ReturnType<typeof fail> => {
  const hit = findDim(Number(params.cid), Number(params.did));
  if (!hit) return fail(404, 'NOT_FOUND', 'Không tìm thấy hạng mục đo');
  const { from, to } = spcWindow(query);
  const dim = hit.item.dim!;
  const lots = lotsOfProduct(hit.p.id, from, to);
  if (lots.length < 2) return { lots: [], grandMean: 0, ucl: 0, lcl: 0 };
  const pooled: number[] = [];
  const points = lots.map((l) => {
    const vals = dimSamples(l, hit.item);
    pooled.push(...vals);
    const s = spcStats(vals, dim.lsl, dim.usl, 1);
    return { lotNo: oqcLotNo(l), date: l.date, mean: s.mean, cpk: s.cpk };
  });
  const all = spcStats(pooled, dim.lsl, dim.usl, 1);
  return { lots: points, grandMean: all.mean, ucl: all.mean + 3 * all.stdDev, lcl: all.mean - 3 * all.stdDev };
});

// ─── Xu hướng từng mẫu (biểu đồ X̄) ────────────────────────────────────────────

route('GET', '/oqc/trend', ({ query }): MeasurementTrend | ReturnType<typeof fail> => {
  const hit = findDim(Number(query.get('componentId')), Number(query.get('dimensionId')));
  if (!hit) return fail(404, 'NOT_FOUND', 'Không tìm thấy hạng mục đo');
  const dim = hit.item.dim!;
  const lotCount = Math.max(1, Number(query.get('lotCount') ?? 30));
  const lots = lotsOfProduct(hit.p.id, query.get('from'), query.get('to')).slice(-lotCount);
  return {
    componentCode: hit.p.code,
    dimensionCode: dim.name,
    nominal: dim.nominal,
    toleranceMin: dim.lsl,
    toleranceMax: dim.usl,
    unit: dim.unit,
    cavityCount: 1,
    lots: lots.map((l) => {
      const vals = dimSamples(l, hit.item);
      return {
        lotNo: oqcLotNo(l),
        date: l.date,
        warn: vals.some((v) => judge(v, dim.lsl, dim.usl) === 'warn'),
        points: vals.map((value, i) => ({
          seq: i + 1,
          cavities: [{ cavityNo: 0, value, isOk: judge(value, dim.lsl, dim.usl) !== 'ng' }],
        })),
      };
    }),
  };
});

// ─── Feed "Đo mới nhất" ──────────────────────────────────────────────────────

route('GET', '/oqc/recent-measurements', ({ query }): OqcRecentMeasurement[] => {
  const limit = Math.min(100, Math.max(1, Number(query.get('limit') ?? 30)));
  // Tháng này + tháng trước (đầu tháng vẫn đủ dòng). Lô mới nhất + 1 lô có cảnh báo gần nhất lên đầu
  // để feed luôn có đủ trạng thái khi demo.
  const base = monthsBetween(null, null, 2).flatMap(oqcLotsOf);
  const flagged = base.slice(1, 80).find((l) => l.result !== 'ok');
  const ordered = [base[0], flagged, ...base.slice(1)].filter((x, i, a): x is OqcLot => !!x && a.indexOf(x) === i);
  const out: OqcRecentMeasurement[] = [];
  for (const lot of ordered) {
    const p = productOf(lot);
    const items = inspectionItems(lot);
    for (const it of p.items) {
      if (!it.dim || out.length >= limit) continue;
      const dim = it.dim;
      const vals = dimSamples(lot, it);
      // Giá trị hiển thị: mẫu xấu nhất (nếu có △ / ✕), không thì mẫu cuối.
      const worstVal = vals.reduce((a, b) => (Math.abs(b - dim.nominal) > Math.abs(a - dim.nominal) ? b : a));
      const row = items.find((x) => x.seq === it.seq)!;
      out.push({
        oqcLotId: lot.id,
        componentId: p.id,
        drawingDimId: dim.id,
        dimensionCode: dim.name,
        componentCode: p.code,
        customerCode: p.customerCode,
        lotNo: oqcLotNo(lot),
        value: row.verdict === 'OK' ? vals[vals.length - 1] : worstVal,
        nominal: dim.nominal,
        toleranceMin: dim.lsl,
        toleranceMax: dim.usl,
        verdictSymbol: verdictSymbol(row.verdict ?? 'OK'),
        inspectionDate: lot.date,
      });
    }
    if (out.length >= limit) break;
  }
  return out;
});
