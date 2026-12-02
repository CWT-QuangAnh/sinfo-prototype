// ─── Mock API — màn chi tiết IQC ─────────────────────────────────────────────
//
// Danh sách phiếu, phiếu chi tiết (ma trận + log lỗi), SPC / xu hướng, mã thiếu CAV, đánh giá ban đầu,
// "Đo mới nhất", lô về, bảo trì nguồn và xuất file. Danh sách tháng = đúng bộ phiếu Wall đếm
// (`iqcLotsOf`), nên KPI / Wall / danh sách luôn khớp số.

import dayjs from 'dayjs';
import type { IqcArrival } from '@/api/iqc/arrivals';
import type { CavDiscrepancy, CavDiscrepancyRow } from '@/api/iqc/cav';
import type { EvalItem, InitialEvalDetail, InitialEvalSummary } from '@/api/iqc/initialEval';
import type { SourceCheck, SyncResult } from '@/api/iqc/maintenance';
import type { SpcResult } from '@/api/iqc/spc';
import type { SpcDimension } from '@/api/iqc/spcDimensions';
import type { SpcTrend, SpcTrendPoint } from '@/api/iqc/spcTrend';
import type { MeasurementTrend, TrendLot, TrendPoint } from '@/api/iqc/trend';
import type {
  DimensionBlock,
  IqcDefect,
  IqcLotDetail,
  IqcLotStatus,
  IqcLotSummary,
  RecentDimension,
} from '@/api/iqc/types';
import type { Component } from '@/api/master/components';
import { fail, paged, route } from '../core';
import { IQC_COMPONENTS, supplierById, type Dim, type IqcComponent } from '../data/master';
import { PHASE2_LOTS, iqcLotsOf, samplesOf, type IqcLot, type LotResult } from '../data/lots';
import { cavRangeText } from '@/phase2/data/moldSeed';
import { currentMonth, hash, isKnownMonth, judge, worst } from '../data/seed';
import {
  INITIAL_EVALS,
  SYMBOL,
  compById,
  componentLots,
  evalCavs,
  findIqcLot,
  lotHeader,
  lotMeasures,
  lotsBetween,
  measuredCavs,
  spcStats,
  supplierOf,
  type DimMeasure,
  type EvalRecord,
  type Sample,
} from '../data/iqcDetail';

const VERDICT: Record<LotResult, 'OK' | 'WARN' | 'NG'> = { ok: 'OK', warn: 'WARN', ng: 'NG' };
const num = (q: URLSearchParams, k: string): number | null => {
  const v = q.get(k);
  return v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
};
const notFound = () => fail(404, 'IQC_LOT_NOT_FOUND', 'Không tìm thấy phiếu IQC');
const tolRaw = (d: Dim) => `±${d.tol}`;

// ─── Danh sách phiếu + phiếu chi tiết ────────────────────────────────────────

function lotSummary(lot: IqcLot): IqcLotSummary {
  const comp = compById(lot.componentId)!;
  const h = lotHeader(lot);
  const status: IqcLotStatus = lot.result === 'ng' ? 'NG' : 'OK';
  return {
    id: lot.id,
    lotNo: h.lotLabel,
    componentCode: comp.code,
    supplierCode: supplierById(comp.supplierId).code,
    inspectionDate: lot.date,
    status,
    // Đếm theo VỊ TRÍ (cột ma trận), như backend: OK + △ + NG = số vị trí đo.
    okCount: comp.dims.length - lot.warnCount - lot.ngCount,
    ngCount: lot.ngCount,
    warnCount: lot.warnCount,
    verifiedAt: null,
    type: comp.type,
    finalVerdict: status,
    inspectorName: h.inspector,
  };
}

route('GET', '/iqc/lots', ({ query }) => {
  const from = query.get('from') || undefined;
  const to = query.get('to') || undefined;
  const componentId = num(query, 'componentId');
  const supplierId = num(query, 'supplierId');
  const status = query.get('status');
  const result = query.get('result');
  const type = query.get('type');
  // Không có khoảng ngày → tháng hiện tại.
  const lots = [...lotsBetween(from, to, 1)].filter((l) => {
    const comp = compById(l.componentId)!;
    if (componentId != null && l.componentId !== componentId) return false;
    if (supplierId != null && comp.supplierId !== supplierId) return false;
    if (type && comp.type !== type) return false;
    if (status === 'NG' && l.result !== 'ng') return false;
    if (status === 'OK' && l.result === 'ng') return false;
    if (status === 'PENDING' || status === 'PARTIAL_OK') return false;
    // Lọc "Đánh giá": OK / NG theo trạng thái, Sát NG = warnCount > 0 (như backend).
    if (result === 'ok' && l.result === 'ng') return false;
    if (result === 'ng' && l.result !== 'ng') return false;
    if (result === 'warn' && l.warnCount === 0) return false;
    return true;
  });
  return paged(lots.map(lotSummary), query, 20);
});

function dimensionBlock(m: DimMeasure): DimensionBlock {
  const { dim } = m;
  return {
    drawingDimId: dim.id,
    dimensionCode: dim.code,
    nominal: dim.nominal,
    nominalRaw: String(dim.nominal),
    toleranceMin: dim.lsl,
    toleranceMax: dim.usl,
    unit: dim.unit,
    dimensionName: dim.name,
    toleranceRaw: tolRaw(dim),
    verdict: VERDICT[m.verdict],
    verdictSymbol: SYMBOL[m.verdict],
    page: 1,
    cavities: m.samples.map((s) => ({
      cavityNo: s.cavityNo,
      measureSeq: s.measureSeq,
      value: s.value,
      valueText: null,
      isOk: s.verdict !== 'ng',
      lotNo: s.lotNo,
    })),
  };
}

const DEFECT_LABEL: Record<number, string> = {
  201: 'ACTUAL UNDER MIN',
  202: 'ACTUAL OVER MAX',
  211: 'ACTUAL CLOSE TO MIN',
  212: 'ACTUAL CLOSE TO MAX',
};

/** Mã lỗi của 1 mẫu: 201/202 NG dưới/trên, 211/212 sát dưới/trên; null khi OK. */
function defectCode(s: Sample, dim: Dim): number | null {
  if (s.verdict === 'ok') return null;
  const low = s.value < dim.nominal;
  return s.verdict === 'ng' ? (low ? 201 : 202) : low ? 211 : 212;
}

/** Log lỗi: 1 dòng / (vị trí, mã lỗi), tính lại từ chính ma trận đo. */
function defectsOf(measures: DimMeasure[], comp: IqcComponent): IqcDefect[] {
  const out: IqcDefect[] = [];
  measures.forEach(({ dim, samples }) => {
    [201, 202, 211, 212].forEach((code) => {
      const hits = samples.filter((s) => defectCode(s, dim) === code);
      if (hits.length === 0) return;
      const scope =
        comp.type === 'LOTNO'
          ? [...new Set(hits.map((s) => s.lotNo ?? ''))].join(', ')
          : `CAV ${[...new Set(hits.map((s) => s.cavityNo))].sort((a, b) => a - b).join(', ')}`;
      out.push({
        ordinal: out.length + 1,
        position: dim.code,
        specRaw: `${dim.nominal} ${tolRaw(dim)}`,
        phenomenon: `${DEFECT_LABEL[code]} ${hits.map((s) => s.value).join('; ')}`,
        code,
        scope,
        count: hits.length,
        sheetPage: 1,
      });
    });
  });
  return out;
}

function lotDetail(lot: IqcLot): IqcLotDetail {
  const comp = compById(lot.componentId)!;
  const h = lotHeader(lot);
  const measures = lotMeasures(lot);
  return {
    ...lotSummary(lot),
    componentId: comp.id,
    reportNo: h.reportNo,
    supplierName: supplierById(comp.supplierId).name,
    inspectedByEmpCode: h.empCode,
    verifiedByUserName: null,
    sourceFilePath: h.sourceFilePath,
    importedAt: dayjs(lot.date).hour(17).toISOString(),
    rev: h.rev,
    partName: comp.name,
    lotQuantity: h.lotQuantity,
    sampleQuantity: measures[0]?.samples.length ?? null,
    aql: '0.65',
    inspectionLevel: 'S-2',
    inspectionAdjustment: 'Thường',
    arrivalReceiveDate: h.arrivalDate,
    distinction: 'Hàng thường',
    roomTemperature: '24°C',
    rohs: 'OK',
    inspectorName: h.inspector,
    approverName: h.approver,
    confirmerName: h.confirmer,
    lotNos: h.lotNos,
    measurementsByDimension: measures.map(dimensionBlock),
    defects: defectsOf(measures, comp),
    overflowSheetCount: 0,
  };
}

route('GET', '/iqc/lots/:id', ({ params }) => {
  const lot = findIqcLot(Number(params.id));
  return lot ? lotDetail(lot) : notFound();
});

// ─── Xuất phiếu (CSV của ma trận đo) ─────────────────────────────────────────

route('GET', '/iqc/lots/:id/export', ({ params }) => {
  const lot = findIqcLot(Number(params.id));
  if (!lot) return notFound();
  const d = lotDetail(lot);
  const cell = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const isLot = d.type === 'LOTNO';
  const blocks = d.measurementsByDimension;
  const lines: unknown[][] = [
    ['Phiếu kiểm tra IQC', d.reportNo],
    ['NCC', d.supplierName, 'Mã bản vẽ', d.componentCode, 'Tên', d.partName, 'Rev', d.rev],
    ['Ngày KT', d.inspectionDate, 'Số lượng lô', d.lotQuantity, 'AQL', d.aql, 'Mức KT', d.inspectionLevel],
    ['Người KT', d.inspectorName, 'Người duyệt', d.approverName, 'Đánh giá', d.status],
    [],
    [isLot ? 'Lot NO' : 'Cav', 'Mẫu', ...blocks.map((b) => `KT${b.dimensionCode} ${b.dimensionName ?? ''}`)],
    ['', 'Tiêu chuẩn', ...blocks.map((b) => `${b.nominal} ${b.toleranceRaw}`)],
    ...blocks[0].cavities.map((c, i) => [
      isLot ? c.lotNo : `#${c.cavityNo}`,
      c.measureSeq,
      ...blocks.map((b) => b.cavities[i]?.value),
    ]),
    ['', 'Đánh giá', ...blocks.map((b) => b.verdictSymbol)],
  ];
  const csv = '﻿' + lines.map((r) => r.map(cell).join(',')).join('\r\n');
  return { kind: 'blob', blob: new Blob([csv], { type: 'text/csv' }), filename: `IQC_${d.reportNo}.csv` };
});

// ─── Bảo trì nguồn ("Cập nhật lại") — luôn thành công, không đổi dữ liệu ─────

route('GET', '/iqc/lots/:id/source-check', ({ params }): SourceCheck | ReturnType<typeof notFound> => {
  const lot = findIqcLot(Number(params.id));
  if (!lot) return notFound();
  const h = lotHeader(lot);
  return {
    sourceFilePath: h.sourceFilePath,
    fileStatus: 'PRESENT',
    lotsInFile: [{ id: lot.id, reportNo: h.reportNo }],
    toleranceMismatches: [],
    attachmentCount: 0,
  };
});
route('POST', '/iqc/lots/:id/reingest', ({ params }) => ({ lotId: Number(params.id) }));
route('DELETE', '/iqc/lots/:id/source', () => ({ deletedLots: 1 }));
route('POST', '/iqc/lots/:id/dimensions/:dimId/sync-master', (): SyncResult => ({ reingested: 0, failed: [] }));

// ─── SPC ─────────────────────────────────────────────────────────────────────

/** Giá trị của 1 vị trí trong 1 phiếu (lọc theo Cav nếu có). */
function dimValues(lot: IqcLot, dimId: number, cav: number | null): { m: DimMeasure; samples: Sample[] } | null {
  const m = lotMeasures(lot).find((x) => x.dim.id === dimId);
  if (!m) return null;
  return { m, samples: cav == null ? m.samples : m.samples.filter((s) => s.cavityNo === cav) };
}

route('GET', '/iqc/lots/:id/dimensions/:dimId/spc', ({ params }) => {
  const lot = findIqcLot(Number(params.id));
  if (!lot) return notFound();
  const hit = dimValues(lot, Number(params.dimId), null);
  if (!hit) return fail(404, 'DIMENSION_NOT_FOUND', 'Không tìm thấy vị trí đo');
  const s = spcStats(hit.samples.map((x) => x.value), hit.m.dim.lsl, hit.m.dim.usl);
  const out: SpcResult = { ...s, cp: s.cp ?? 0, cpk: s.cpk ?? 0 };
  return out;
});

route('GET', '/iqc/spc-dimensions', ({ query }): SpcDimension[] => {
  const comp = compById(num(query, 'componentId') ?? -1);
  return (comp?.dims ?? []).map((d) => ({
    drawingDimId: d.id,
    dimensionCode: d.code,
    dimensionName: d.name,
    nominal: d.nominal,
    toleranceMin: d.lsl,
    toleranceMax: d.usl,
    unit: d.unit,
    pair: false,
  }));
});

route('GET', '/iqc/spc-cavities', ({ query }): number[] => {
  const comp = compById(num(query, 'componentId') ?? -1);
  return comp && comp.type === 'CAV' ? measuredCavs(comp) : [];
});

/** Tham số chung của trend / spc-trend: mã linh kiện, vị trí, số lô, khoảng ngày, Cav. */
function trendInput(query: URLSearchParams, defaultLots: number) {
  const comp = compById(num(query, 'componentId') ?? -1);
  const dim = comp?.dims.find((d) => d.id === num(query, 'dimensionId'));
  if (!comp || !dim) return null;
  const lotCount = Math.max(1, num(query, 'lotCount') ?? defaultLots);
  // Cũ → mới cho biểu đồ.
  const lots = componentLots(comp.id, lotCount, query.get('from') || undefined, query.get('to') || undefined).reverse();
  return { comp, dim, lots, cav: num(query, 'cav') };
}

route('GET', '/iqc/trend', ({ query }) => {
  const input = trendInput(query, 5);
  if (!input) return fail(404, 'DIMENSION_NOT_FOUND', 'Không tìm thấy vị trí đo');
  const { comp, dim, lots, cav } = input;
  const trendLots: TrendLot[] = lots.map((lot) => {
    const hit = dimValues(lot, dim.id, cav)!;
    const bySeq = new Map<number, TrendPoint>();
    hit.samples.forEach((s) => {
      const p = bySeq.get(s.measureSeq) ?? { seq: s.measureSeq, cavities: [] };
      p.cavities.push({ cavityNo: s.cavityNo, value: s.value, isOk: s.verdict !== 'ng', lotNo: s.lotNo ?? lotHeader(lot).lotNos[0] });
      bySeq.set(s.measureSeq, p);
    });
    return {
      lotNo: lotHeader(lot).lotLabel,
      date: lot.date,
      warn: hit.m.verdict === 'warn',
      points: [...bySeq.values()].sort((a, b) => a.seq - b.seq),
    };
  });
  const out: MeasurementTrend = {
    componentCode: comp.code,
    dimensionCode: dim.code,
    nominal: dim.nominal,
    toleranceMin: dim.lsl,
    toleranceMax: dim.usl,
    unit: dim.unit,
    cavityCount: comp.type === 'CAV' ? comp.cavCount : 0,
    lots: trendLots,
  };
  return out;
});

route('GET', '/iqc/spc-trend', ({ query }) => {
  const input = trendInput(query, 30);
  if (!input) return fail(404, 'DIMENSION_NOT_FOUND', 'Không tìm thấy vị trí đo');
  const { comp, dim, lots, cav } = input;
  const all: number[] = [];
  const points: SpcTrendPoint[] = lots.map((lot) => {
    const vals = dimValues(lot, dim.id, cav)!.samples.map((s) => s.value);
    all.push(...vals);
    const s = spcStats(vals, dim.lsl, dim.usl);
    return { lotNo: lotHeader(lot).lotLabel, date: lot.date, n: s.n, mean: s.mean, cpk: s.cpk };
  });
  const o = spcStats(all, dim.lsl, dim.usl);
  const out: SpcTrend = {
    componentCode: comp.code,
    dimensionCode: dim.code,
    nominal: dim.nominal,
    lsl: dim.lsl,
    usl: dim.usl,
    unit: dim.unit,
    specVaries: false,
    points,
    overall: { n: o.n, mean: o.mean, stdDev: o.stdDev, cp: o.cp, cpk: o.cpk, histogram: o.histogram },
  };
  return out;
});

// ─── Mã linh kiện IQC (bộ lọc) ───────────────────────────────────────────────

route('GET', '/iqc/component-options', (): Component[] =>
  IQC_COMPONENTS.map((c) => {
    const sup = supplierById(c.supplierId);
    return {
      id: c.id,
      code: c.code,
      nameVi: c.name,
      nameJa: null,
      drawingNo: c.code,
      supplierId: sup.id,
      supplierCode: sup.code,
      categoryId: null,
      categoryCode: null,
      customerId: null,
      customerCode: null,
      status: 'ACTIVE',
      createdAt: '2026-01-05T08:00:00Z',
      updatedAt: null,
      version: 0,
    };
  }),
);

// ─── Mã thiếu CAV ────────────────────────────────────────────────────────────

/** Ghi chú "lý do thiếu CAV" — sửa được trong phiên demo. Khoá = id phiếu. */
export const cavNotes = new Map<number, string>();

route('GET', '/iqc/cav-discrepancy', ({ query }): CavDiscrepancy => {
  const month = query.get('month') || currentMonth();
  const lots = isKnownMonth(month) ? iqcLotsOf(month) : [];
  const rows: CavDiscrepancyRow[] = [];
  lots.forEach((lot) => {
    const comp = compById(lot.componentId)!;
    // Lô từ CWT-CQMS: CAV thiếu + lý do do người đo khai trên phiếu.
    const p2Missing = PHASE2_LOTS.get(lot.id)?.cavMissing;
    const missingCavs = p2Missing ? p2Missing.cavs : PHASE2_LOTS.has(lot.id) ? [] : comp.missingCavs;
    if (missingCavs.length === 0) return;
    const sup = supplierById(comp.supplierId);
    const p2Note = p2Missing ? `${p2Missing.stopped ? 'CAV bít / ngừng' : 'Có SX, không lấy mẫu'}: ${p2Missing.reason} (CWT-CQMS)` : null;
    rows.push({
      iqcLotId: lot.id,
      inspectionDate: lot.date,
      drawingCode: comp.code,
      lotNo: lotHeader(lot).lotLabel,
      partName: comp.name,
      supplierName: sup.name,
      supplierCode: sup.code,
      totalCav: comp.cavCount,
      cavRange: cavRangeText(comp.cavIds),
      measuredCount: comp.cavCount - missingCavs.length,
      missingCavs,
      note: cavNotes.get(lot.id) ?? p2Note,
    });
  });
  // Mới nhất trước, cùng ngày theo mã bản vẽ (như backend).
  rows.sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate) || a.drawingCode.localeCompare(b.drawingCode));
  return {
    period: month,
    frozen: month < currentMonth(),
    missingCodeCount: new Set(rows.map((r) => r.drawingCode)).size,
    missingEventCount: rows.length,
    rows,
  };
});

route('PUT', '/iqc/cav-discrepancy/:lotId/note', ({ params, body }) => {
  const iqcLotId = Number(params.lotId);
  const note = String((body as { note?: unknown } | null)?.note ?? '').trim();
  if (note) cavNotes.set(iqcLotId, note);
  else cavNotes.delete(iqcLotId);
  return { iqcLotId, note: note || null };
});

// ─── Đánh giá ban đầu ────────────────────────────────────────────────────────

function evalItems(e: EvalRecord): EvalItem[] {
  const cavs = evalCavs(e.comp);
  const len = e.comp.dims.length;
  const flagDim = e.id % len;
  const flagCav = cavs[hash(`ev-cav|${e.id}`) % cavs.length];
  return e.comp.dims.map((dim, i) => ({
    no: i + 1,
    specNominal: String(dim.nominal),
    toleranceRaw: tolRaw(dim),
    tool: ['Thước cặp', 'Panme', 'Máy đo 3D', 'Pin gauge', 'Máy chiếu biên dạng'][hash(`tool|${dim.id}`) % 5],
    specUpper: `+${dim.tol}`,
    specLower: `-${dim.tol}`,
    limitUpper: String(dim.usl),
    limitLower: String(dim.lsl),
    cavities: cavs.map((cav) => {
      const flag: LotResult = i === flagDim && cav === flagCav ? e.flag : 'ok';
      const samples = samplesOf(`eval|${e.id}|${cav}`, dim, 5, flag);
      const v = worst(samples.map((s) => judge(s, dim.lsl, dim.usl)));
      return { cavityLabel: `CAV ${cav}`, cavityNo: cav, samples, verdictSymbol: SYMBOL[v] };
    }),
  }));
}

function evalSummary(e: EvalRecord): InitialEvalSummary {
  const sup = supplierOf(e.comp);
  return {
    id: e.id,
    supplierName: sup.name,
    supplierCode: sup.code,
    drawingNo: e.comp.code,
    partName: e.comp.name,
    rev: 'A',
    inspectionDate: e.date,
    overallVerdict: VERDICT[e.flag],
  };
}

route('GET', '/iqc/initial-evaluations', ({ query }) => {
  const supplierId = num(query, 'supplierId');
  const q = (query.get('component') ?? '').trim().toLowerCase();
  const list = INITIAL_EVALS.filter(
    (e) =>
      (supplierId == null || e.comp.supplierId === supplierId) &&
      (!q || e.comp.code.toLowerCase().includes(q) || e.comp.name.toLowerCase().includes(q)),
  );
  return paged(list.map(evalSummary), query, 20);
});

route('GET', '/iqc/initial-evaluations/:id', ({ params }) => {
  const e = INITIAL_EVALS.find((x) => x.id === Number(params.id));
  if (!e) return fail(404, 'INITIAL_EVAL_NOT_FOUND', 'Không tìm thấy hồ sơ đánh giá ban đầu');
  const out: InitialEvalDetail = {
    ...evalSummary(e),
    classification: e.classification,
    productionMethod: e.productionMethod,
    measureTemp: '23 ± 2°C',
    inspector: e.inspector,
    approver: e.approver,
    items: evalItems(e),
  };
  return out;
});

// ─── Đo mới nhất (feed) ──────────────────────────────────────────────────────

route('GET', '/iqc/recent-dimensions', ({ query }): RecentDimension[] => {
  const limit = Math.max(1, num(query, 'limit') ?? 5);
  const out: RecentDimension[] = [];
  for (const lot of lotsBetween(undefined, undefined, 2)) {
    const comp = compById(lot.componentId)!;
    const h = lotHeader(lot);
    for (const { dim, samples } of lotMeasures(lot)) {
      // Mỗi vị trí lấy giá trị xa danh nghĩa nhất → giá trị △ / ✕ của phiếu luôn lên feed.
      const s = samples.reduce((a, b) => (Math.abs(b.value - dim.nominal) > Math.abs(a.value - dim.nominal) ? b : a));
      out.push({
        iqcLotId: lot.id,
        dimensionCode: dim.code,
        dimensionName: dim.name,
        unit: dim.unit,
        componentCode: comp.code,
        componentId: comp.id,
        supplierCode: supplierById(comp.supplierId).code,
        lotNo: s.lotNo ?? h.lotLabel,
        value: s.value,
        nominal: dim.nominal,
        toleranceMin: dim.lsl,
        toleranceMax: dim.usl,
        verdictSymbol: SYMBOL[s.verdict],
        inspectionDate: lot.date,
      });
      if (out.length >= limit) return out;
    }
  }
  return out;
});

// ─── Danh sách lô về ─────────────────────────────────────────────────────────

route('GET', '/iqc/arrivals', ({ query }) => {
  const month = query.get('month') || currentMonth();
  const supplierId = num(query, 'supplierId');
  const componentId = num(query, 'componentId');
  const result = query.get('result');
  const lots = (isKnownMonth(month) ? iqcLotsOf(month) : []).filter((l) => {
    const comp = compById(l.componentId)!;
    if (supplierId != null && comp.supplierId !== supplierId) return false;
    if (componentId != null && l.componentId !== componentId) return false;
    if (result === 'ok' && l.result === 'ng') return false;
    if (result === 'ng' && l.result !== 'ng') return false;
    return true;
  });
  const rows: IqcArrival[] = lots.map((lot, i) => {
    const comp = compById(lot.componentId)!;
    const sup = supplierById(comp.supplierId);
    const h = lotHeader(lot);
    return {
      stt: i + 1,
      idLo: `ARR-${dayjs(lot.date).format('YYMMDD')}-${String(lot.seq).padStart(4, '0')}`,
      receivedAt: h.arrivalDate,
      componentCode: comp.code,
      description: comp.name,
      supplierName: sup.name,
      supplierCode: sup.code,
      qty: h.lotQuantity,
      quality: lot.result === 'ng' ? 'NG' : 'OK',
      idNo: h.lotNos[0],
      linked: true,
      iqcLotId: lot.id,
    };
  });
  return paged(rows, query, 20);
});
