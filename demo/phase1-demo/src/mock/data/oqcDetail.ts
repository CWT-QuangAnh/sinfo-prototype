// ─── Dữ liệu mẫu — chi tiết phiếu OQC (giá trị đo từng mẫu) ──────────────────
//
// Mỗi phiếu OQC: 9 hạng mục của mã clutch, 5 mẫu / hạng mục. Giá trị số lấy từ CÙNG chuỗi 10 giá trị
// mà ô Wall vẽ sparkline (`oqcLotCard`), nên phiếu mở từ Wall khớp số. Phiếu △ / NG đặt giá trị
// sát / ngoài giới hạn vào đúng hạng mục ô Wall đang hiển thị (+ hạng mục kế tiếp nếu △ = 2).

import dayjs from 'dayjs';
import type { OqcInspectionItem, OqcLotDetail, OqcLotSummary, OqcSample, OqcVerdict } from '@/api/oqc/types';
import { OQC_PRODUCTS, customerByCode, type OqcItem, type OqcProduct } from './master';
import { PHASE2_LOTS, oqcLotsOf, samplesOf, type LotResult, type OqcLot } from './lots';
import { hash, judge, worst } from './seed';
import { APPROVERS, INSPECTORS, inRange, monthOfId, monthsBetween, nameOf } from './detailShared';

export const productOf = (lot: OqcLot): OqcProduct => OQC_PRODUCTS.find((p) => p.id === lot.productId)!;

/** Số lô: line · ngày · thứ tự trong tháng (duy nhất). Ô Wall dùng cùng hàm này. */
export const oqcLotNo = (lot: OqcLot) => PHASE2_LOTS.get(lot.id)?.lotNo ?? `${lot.line}-${dayjs(lot.date).format('YYMMDD')}-${String(lot.seq).padStart(3, '0')}`;

export const oqcLotById = (id: number): OqcLot | undefined => oqcLotsOf(monthOfId(id)).find((l) => l.id === id);

/** Phiếu trong khoảng ngày, mới nhất trước (không có ngày → 12 tháng gần nhất). */
export function oqcLotsBetween(from?: string | null, to?: string | null): OqcLot[] {
  return monthsBetween(from, to).flatMap((m) => oqcLotsOf(m).filter((l) => inRange(l.date, from, to)));
}

/** Hạng mục bị đánh dấu △ / ✕ của phiếu: seq hạng mục → mức. */
function flagsOf(lot: OqcLot): Map<number, LotResult> {
  const out = new Map<number, LotResult>();
  if (lot.result === 'ok') return out;
  const dims = productOf(lot).items.filter((it) => it.dim);
  const at = hash(`card|${lot.id}`) % dims.length; // = hạng mục ô Wall hiển thị
  if (lot.result === 'ng') out.set(dims[at].seq, 'ng');
  else for (let k = 0; k < lot.warnCount; k++) out.set(dims[(at + k) % dims.length].seq, 'warn');
  return out;
}

const sampleCache = new Map<string, number[]>();

/** 5 giá trị đo của 1 hạng mục số — cửa sổ 5 trong 10 giá trị của ô Wall, luôn chứa giá trị bị đánh dấu. */
export function dimSamples(lot: OqcLot, item: OqcItem): number[] {
  const dim = item.dim!;
  const key = `${lot.id}|${dim.id}`;
  const hit = sampleCache.get(key);
  if (hit) return hit;
  const p2 = PHASE2_LOTS.get(lot.id);
  if (p2) {
    const vals = (p2.values[String(item.seq)] ?? []).filter((v): v is number => typeof v === 'number');
    sampleCache.set(key, vals);
    return vals;
  }
  const flag = flagsOf(lot).get(item.seq) ?? 'ok';
  const seed = `oqc|${lot.id}`;
  const ten = samplesOf(seed, dim, 10, flag);
  const at = hash(`at|${seed}|${dim.id}`) % 10;
  const start = flag === 'ok' ? 0 : Math.min(5, Math.max(0, at - 2));
  const vals = ten.slice(start, start + 5);
  sampleCache.set(key, vals);
  return vals;
}

const VERDICT: Record<LotResult, OqcVerdict> = { ok: 'OK', warn: 'WARN', ng: 'NG' };
const SYMBOL: Record<OqcVerdict, string> = { OK: '○', WARN: '△', NG: '✕' };
export const verdictSymbol = (v: OqcVerdict) => SYMBOL[v];

export function inspectionItems(lot: OqcLot): OqcInspectionItem[] {
  return productOf(lot).items.map((it) => {
    let samples: OqcSample[];
    let verdict: OqcVerdict;
    if (it.dim) {
      const dim = it.dim;
      const js = dimSamples(lot, it).map((v) => judge(v, dim.lsl, dim.usl));
      samples = dimSamples(lot, it).map((value, i) => ({
        cavityNo: 0,
        measureSeq: i + 1,
        value,
        valueText: null,
        isOk: js[i] !== 'ng',
        verdict: VERDICT[js[i]],
      }));
      verdict = VERDICT[worst(js)];
    } else {
      // Lô từ Phase 2: OK / NG đúng như người đo chọn.
      const p2 = PHASE2_LOTS.get(lot.id)?.values[String(it.seq)];
      const marks = p2 ? p2.map((v) => (v === 'NG' ? 'NG' : 'OK')) : ['OK', 'OK', 'OK', 'OK', 'OK'];
      samples = marks.map((m, i) => ({
        cavityNo: 0,
        measureSeq: i + 1,
        value: null,
        valueText: m,
        isOk: null,
        verdict: m === 'NG' ? ('NG' as const) : ('OK' as const),
      }));
      verdict = marks.includes('NG') ? 'NG' : 'OK';
    }
    return {
      seq: it.seq,
      groupName: it.group,
      itemName: it.name,
      specRaw: it.dim ? `${it.spec} ${it.dim.unit}` : it.spec,
      method: it.method,
      itemType: it.type,
      verdict,
      verdictSymbol: SYMBOL[verdict],
      drawingDimId: it.dim?.id ?? null,
      samples,
    };
  });
}

function counts(items: OqcInspectionItem[]) {
  const all = items.flatMap((it) => it.samples);
  const ng = all.filter((s) => s.verdict === 'NG').length;
  return { okCount: all.length - ng, ngCount: ng, warnCount: items.filter((it) => it.verdict === 'WARN').length };
}

export function oqcLotSummary(lot: OqcLot): OqcLotSummary {
  const p = productOf(lot);
  const c = counts(inspectionItems(lot));
  return {
    id: lot.id,
    lotNo: oqcLotNo(lot),
    componentCode: p.code,
    customerPartNo: p.customerPartNo,
    lineCode: null,
    customerCode: p.customerCode,
    customerName: customerByCode(p.customerCode).name,
    productionDate: dayjs(lot.date).subtract(1, 'day').format('YYYY-MM-DD'),
    inspectionDate: lot.date,
    shipDate: dayjs(lot.date).add(1, 'day').format('YYYY-MM-DD'),
    status: lot.result === 'ng' ? 'NG' : 'OK',
    ...c,
    modelNo: p.model,
    partNo: p.customerPartNo,
  };
}

export function oqcLotDetail(lot: OqcLot): OqcLotDetail {
  const p = productOf(lot);
  const items = inspectionItems(lot);
  const s = oqcLotSummary(lot);
  return {
    id: s.id,
    lotNo: s.lotNo,
    componentCode: s.componentCode,
    lineCode: null,
    customerCode: s.customerCode,
    productionDate: s.productionDate,
    shipDate: s.shipDate,
    status: s.status,
    okCount: s.okCount,
    ngCount: s.ngCount,
    warnCount: s.warnCount,
    componentId: p.id,
    inspectionDate: lot.date,
    quantityTotal: PHASE2_LOTS.get(lot.id)?.qty ?? (20 + (hash(`qty|${lot.id}`) % 41)) * 100,
    modelNo: p.model,
    partName: p.name,
    partNo: p.customerPartNo,
    customerPartNo: p.customerPartNo,
    customerName: s.customerName,
    inspectorName: PHASE2_LOTS.get(lot.id)?.inspector ?? nameOf(INSPECTORS, `insp|${lot.id}`),
    approverName: PHASE2_LOTS.get(lot.id)?.approver ?? nameOf(APPROVERS, `appr|${lot.id}`),
    sourceFilePath: PHASE2_LOTS.has(lot.id) ? `CWT-CQMS · ${PHASE2_LOTS.get(lot.id)!.sheetCode}` : null,
    inspectionItems: items,
  };
}
