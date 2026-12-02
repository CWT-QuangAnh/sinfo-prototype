// ─── Dữ liệu mẫu — chi tiết phiếu IPQC theo máy ──────────────────────────────
//
// Mỗi máy có bộ hạng mục riêng (máy 'var' có kích thước số, ASSY / TAPE chỉ kiểm tra ngoại quan).
// Mã bản vẽ (sku) theo máy × model 50TC / 35TC / 42TB / 28TA; TAPE dùng luôn model làm sku.
// Phiếu △ / NG có giá trị sát / ngoài giới hạn ở đúng số hạng mục tương ứng.

import type { IpqcItem, IpqcLotDetail, IpqcLotSummary, IpqcMachine } from '@/api/ipqc/types';
import type { Dim } from './master';
import { PHASE2_LOTS, ipqcLotsOf, samplesOf, type IpqcLot, type LotResult } from './lots';
import { hash, judge, round, worst } from './seed';
import { APPROVERS, INSPECTORS, inRange, monthOfId, monthsBetween, nameOf } from './detailShared';
import REAL from '@/phase2/data/real.json';

/** Mã IPQC thật: bobbin 15TL chèn pin (H09A18000004), form "Bảng kiểm tra chèn pin 15TL" — thêm vào máy PIN. */
const REAL_PIN = REAL.ipqcPin15tl;
const REAL_PIN_READS = 5;

type ItemDef = {
  name: string;
  type: 'check' | 'dim';
  std?: string;
  tool: string | null;
  unit?: string;
  base?: number;
  tol?: number;
  /** Danh nghĩa đổi theo cỡ model. */
  scale?: boolean;
  /** Số lần đo (mặc định = số cột của máy). */
  reads?: number;
};

const MODELS = ['50TC', '35TC', '42TB', '28TA'] as const;
const MODEL_SCALE: Record<string, number> = { '50TC': 1, '35TC': 0.86, '42TB': 0.93, '28TA': 0.78 };

const READS: Record<IpqcMachine, number> = { JAM: 8, COIL: 8, WELD: 10, PIN: 10, ASSY: 7, TAPE: 9 };
const FORM: Record<IpqcMachine, string | null> = {
  JAM: 'F01-Q-PR-PR-012',
  COIL: 'F01-Q-PR-PR-010',
  WELD: null,
  PIN: 'F07-G-QC-PR-008',
  ASSY: null,
  TAPE: 'F01-Q-PR-PR-020',
};

const ITEMS: Record<IpqcMachine, ItemDef[]> = {
  JAM: [
    { name: 'Ngoại quan', type: 'check', std: 'Không bavia, nứt, móp', tool: 'Mắt thường' },
    { name: 'Chiều cao Jam', type: 'dim', tool: 'Thước cặp', unit: 'mm', base: 6.5, tol: 0.05, scale: true },
    { name: 'Đường kính lỗ', type: 'dim', tool: 'Pin gauge', unit: 'mm', base: 3.2, tol: 0.02, scale: true },
    { name: 'Độ phẳng', type: 'dim', tool: 'Đồng hồ so', unit: 'mm', base: 0.03, tol: 0.03 },
  ],
  COIL: [
    { name: 'Ngoại quan cuộn dây', type: 'check', std: 'Không xước men, không lỏng vòng', tool: 'Mắt thường' },
    { name: 'Điện trở cuộn dây', type: 'dim', tool: 'Đồng hồ điện trở', unit: 'Ω', base: 32, tol: 1.5, scale: true },
    { name: 'Đường kính ngoài cuộn', type: 'dim', tool: 'Thước cặp', unit: 'mm', base: 14.2, tol: 0.1, scale: true },
    { name: 'Chiều cao cuộn', type: 'dim', tool: 'Thước cặp', unit: 'mm', base: 5.8, tol: 0.08, scale: true },
  ],
  WELD: [
    { name: 'Chiều dài mối khò', type: 'dim', tool: null, unit: 'mm', base: 2.5, tol: 0.3 },
    { name: 'Độ cao mối khò', type: 'dim', tool: null, unit: 'mm', base: 0.8, tol: 0.15 },
    { name: 'Lực kéo mối khò', type: 'dim', tool: null, unit: 'N', base: 14, tol: 4, reads: 5 },
  ],
  PIN: [
    { name: 'Độ sâu dập', type: 'dim', tool: 'Đồng hồ đo sâu', unit: 'mm', base: 0.45, tol: 0.05 },
    { name: 'Chiều cao pin', type: 'dim', tool: 'Thước cặp', unit: 'mm', base: 3.2, tol: 0.05, scale: true },
    { name: 'Góc pin', type: 'dim', tool: 'Thước đo góc', unit: '°', base: 90, tol: 1.5, reads: 3 },
    { name: 'Lực tuột pin', type: 'dim', tool: 'Máy kéo', unit: 'N', base: 25, tol: 5, reads: 5 },
  ],
  ASSY: [
    { name: 'Ngoại quan sản phẩm', type: 'check', std: 'Không trầy xước, bụi bẩn', tool: 'Mắt thường' },
    { name: 'Lắp đúng chiều', type: 'check', std: 'Đúng chiều theo bản vẽ', tool: 'Mắt thường' },
    { name: 'Đủ linh kiện', type: 'check', std: 'Không thiếu linh kiện', tool: 'Mắt thường' },
    { name: 'Chuyển động trơn', type: 'check', std: 'Quay trơn, không kẹt', tool: 'Tay' },
    { name: 'Nhãn mác', type: 'check', std: 'Rõ, đúng mã', tool: 'Mắt thường' },
  ],
  TAPE: [
    { name: 'Ngoại quan băng dính', type: 'check', std: 'Không nhăn, không bong', tool: 'Mắt thường' },
    { name: 'Số vòng quấn', type: 'check', std: 'Đủ 2 vòng', tool: 'Mắt thường' },
    { name: 'Vị trí dán băng', type: 'check', std: 'Đúng vị trí theo mẫu', tool: 'Mẫu chuẩn' },
    { name: 'Độ bám dính', type: 'check', std: 'Không bong khi uốn', tool: 'Tay' },
  ],
};

/** "Mã IPQC" của từng máy: mã bản vẽ + model. PIN: 1 bản vẽ pin dùng chung cho 2 model. */
const SKUS: Record<IpqcMachine, { sku: string; model: string }[]> = {
  JAM: [['JM-5011', '50TC'], ['JM-3507', '35TC'], ['JM-4203', '42TB'], ['JM-2809', '28TA']].map(([sku, model]) => ({ sku, model })),
  COIL: [['CW-5020', '50TC'], ['CW-3514', '35TC'], ['CW-4216', '42TB'], ['CW-2811', '28TA']].map(([sku, model]) => ({ sku, model })),
  WELD: [['WD-5003', '50TC'], ['WD-3502', '35TC'], ['WD-4205', '42TB'], ['WD-2801', '28TA']].map(([sku, model]) => ({ sku, model })),
  PIN: [['PN-1104', '50TC'], ['PN-1104', '35TC'], ['PN-1210', '42TB'], ['PN-1210', '28TA'], [REAL_PIN.code, REAL_PIN.model]].map(([sku, model]) => ({ sku, model })),
  ASSY: [['AS-5030', '50TC'], ['AS-3522', '35TC'], ['AS-4218', '42TB'], ['AS-2812', '28TA']].map(([sku, model]) => ({ sku, model })),
  TAPE: MODELS.map((m) => ({ sku: m, model: m })),
};

export const skusOf = (machine: IpqcMachine) => SKUS[machine];

const OPERATORS = ['Nguyễn Văn Tài', 'Trần Thị Ngọc', 'Lê Văn Phúc', 'Phạm Thị Hằng', 'Đặng Văn Khoa', 'Võ Thị Yến', 'Bùi Văn Sơn'];

export const skuOfLot = (lot: IpqcLot) => {
  const p2 = PHASE2_LOTS.get(lot.id);
  return p2?.sku ? { sku: p2.sku, model: p2.model ?? '' } : SKUS[lot.machine][hash(`${lot.seq}|sku|${lot.id}`) % SKUS[lot.machine].length];
};

export const ipqcLotById = (id: number): IpqcLot | undefined => ipqcLotsOf(monthOfId(id)).find((l) => l.id === id);

/** Phiếu trong khoảng ngày, mới nhất trước (không có ngày → 12 tháng gần nhất). */
export function ipqcLotsBetween(from?: string | null, to?: string | null): IpqcLot[] {
  return monthsBetween(from, to).flatMap((m) => ipqcLotsOf(m).filter((l) => inRange(l.date, from, to)));
}

/** Ca: máy dạng bảng ghi "Ca N"; WELD / PIN ghi giờ đo. */
function shiftLabel(lot: IpqcLot): string {
  if (lot.machine === 'WELD' || lot.machine === 'PIN') return `${[8, 15, 20][lot.shift - 1] + (hash(`h|${lot.id}`) % 4)}h`;
  return `Ca ${lot.shift}`;
}

/** Máy số: WELD / PIN không ghi trên phiếu → "". */
function machineNo(lot: IpqcLot): string {
  const base: Partial<Record<IpqcMachine, number>> = { JAM: 51, COIL: 71, ASSY: 12, TAPE: 23 };
  const b = base[lot.machine];
  return b == null ? '' : String(b + (hash(`mno|${lot.id}`) % 3)).padStart(3, '0');
}

function dimOf(def: ItemDef, model: string, ordinal: number): Dim {
  const d = (def.base ?? 0) < 1 ? 3 : 2;
  const nominal = def.scale ? round((def.base ?? 0) * MODEL_SCALE[model], d) : (def.base ?? 0);
  const tol = def.tol ?? 0;
  return { id: ordinal, code: String(ordinal), name: def.name, unit: def.unit ?? '', nominal, tol, lsl: round(nominal - tol, 4), usl: round(nominal + tol, 4) };
}

/** Hạng mục bị đánh dấu: thứ tự (ordinal) → mức. */
function flagsOf(lot: IpqcLot): Map<number, LotResult> {
  const out = new Map<number, LotResult>();
  if (lot.result === 'ok') return out;
  const defs = ITEMS[lot.machine];
  const dims = defs.map((d, i) => ({ d, ord: i + 1 })).filter((x) => x.d.type === 'dim');
  const pool = dims.length ? dims : defs.map((d, i) => ({ d, ord: i + 1 }));
  const at = hash(`flag|ipqc|${lot.id}`) % pool.length;
  if (lot.result === 'ng') out.set(pool[at].ord, 'ng');
  else for (let k = 0; k < Math.max(1, lot.warnCount); k++) out.set(pool[(at + k) % pool.length].ord, 'warn');
  return out;
}

const V = { ok: 'OK', warn: 'WARN', ng: 'NG' } as const;

const itemCache = new Map<number, IpqcItem[]>();

export function ipqcItems(lot: IpqcLot): IpqcItem[] {
  const hit = itemCache.get(lot.id);
  if (hit) return hit;
  const p2 = PHASE2_LOTS.get(lot.id);
  if (p2) {
    // Lô từ Phase 2: hạng mục + số đo đúng như phiếu (kể cả form thật chèn pin 15TL).
    const items = p2.items.map((it, i): IpqcItem => {
      const ordinal = i + 1;
      const vals = p2.values[it.no] ?? [];
      const base = { id: lot.id * 100 + ordinal, ordinal, stt: it.no, name: it.name, tool: it.tool || null };
      if (it.kind === 'confirm') {
        return { ...base, type: 'check', stdText: it.spec || null, unit: null, nominal: null, lsl: null, usl: null, verdict: vals.includes('NG') ? 'NG' : 'OK', readings: [] };
      }
      const readings = vals.filter((v): v is number => typeof v === 'number');
      const lsl = it.lsl ?? -Infinity;
      const usl = it.usl ?? Infinity;
      return { ...base, type: 'dim', stdText: it.spec, unit: it.unit, nominal: it.nominal, lsl: it.lsl, usl: it.usl, verdict: V[worst(readings.map((v) => judge(v, lsl, usl)))], readings };
    });
    itemCache.set(lot.id, items);
    return items;
  }
  if (lot.machine === 'PIN' && skuOfLot(lot).sku === REAL_PIN.code) {
    const items = realPinItems(lot);
    itemCache.set(lot.id, items);
    return items;
  }
  const { model } = skuOfLot(lot);
  const flags = flagsOf(lot);
  const items = ITEMS[lot.machine].map((def, i): IpqcItem => {
    const ordinal = i + 1;
    const flag = flags.get(ordinal) ?? 'ok';
    const base = { id: lot.id * 100 + ordinal, ordinal, stt: String(ordinal), name: def.name, tool: def.tool };
    if (def.type === 'check') {
      return { ...base, type: 'check', stdText: def.std ?? null, unit: null, nominal: null, lsl: null, usl: null, verdict: V[flag], readings: [] };
    }
    const dim = dimOf(def, model, ordinal);
    const readings = samplesOf(`ipqc|${lot.id}`, dim, def.reads ?? READS[lot.machine], flag);
    return {
      ...base,
      type: 'dim',
      stdText: `${dim.nominal} ± ${dim.tol} ${dim.unit}`,
      unit: dim.unit,
      nominal: dim.nominal,
      lsl: dim.lsl,
      usl: dim.usl,
      verdict: V[worst(readings.map((v) => judge(v, dim.lsl, dim.usl)))],
      readings,
    };
  });
  itemCache.set(lot.id, items);
  return items;
}

export function ipqcLotSummary(lot: IpqcLot): IpqcLotSummary {
  const { sku, model } = skuOfLot(lot);
  return {
    id: lot.id,
    machine: lot.machine,
    sku,
    model,
    inspectionDate: lot.date,
    shift: shiftLabel(lot),
    machineNo: machineNo(lot),
    operator: PHASE2_LOTS.get(lot.id)?.inspector ?? nameOf(OPERATORS, `op|${lot.id}`),
    verdict: lot.result === 'ng' ? 'NG' : 'OK',
    warnCount: ipqcItems(lot).filter((it) => it.verdict === 'WARN').length,
  };
}

export function ipqcLotDetail(lot: IpqcLot): IpqcLotDetail {
  const s = ipqcLotSummary(lot);
  return {
    ...s,
    formCode: FORM[lot.machine],
    confirmedBy: PHASE2_LOTS.get(lot.id)?.approver ?? nameOf([...APPROVERS, ...INSPECTORS.slice(0, 2)], `cf|${lot.id}`),
    bobinDrawingNo: lot.machine === 'PIN' ? `BB-${s.model}-0${1 + (hash(`bb|${s.model}`) % 4)}` : null,
    pinDrawingNo: lot.machine === 'PIN' ? s.sku : null,
    items: ipqcItems(lot),
  };
}

// ─── Dùng cho Phase 2: form đo của 1 máy × model ─────────────────────────────

export const IPQC_SKUS = SKUS;
export const ipqcFormCode = (machine: IpqcMachine) => FORM[machine];

/** Hạng mục form IPQC của 1 máy × model (Phase 2 dựng lưới đo từ đây, cùng spec với phiếu Phase 1). */
export function ipqcFormItems(machine: IpqcMachine, model: string) {
  return ITEMS[machine].map((def, i) => ({
    ordinal: i + 1,
    name: def.name,
    type: def.type,
    std: def.std ?? null,
    tool: def.tool,
    dim: def.type === 'dim' ? dimOf(def, model, i + 1) : null,
  }));
}

/** Lô chèn pin 15TL: hạng mục + giới hạn theo form thật; số đo sinh quanh giữa vùng cho phép (giới hạn 1 phía:
 *  lực tuột ≥ 12 N → sinh trong 12…24, bavia / độ lệch ≤ 0.2 → sinh trong 0…0.2). Lô △ / NG có 1 hạng mục bị đánh dấu. */
function realPinItems(lot: IpqcLot): IpqcItem[] {
  type Raw = { key: string; name: string; specText?: string; confirm?: boolean; nominal?: number | null; lsl?: number | null; usl?: number | null; unit?: string };
  const raws = REAL_PIN.items as Raw[];
  const measures = raws.map((r, i) => ({ r, i })).filter(({ r }) => !r.confirm && (r.lsl != null || r.usl != null));
  const flagged = lot.result === 'ok' || !measures.length ? -1 : measures[hash(`flag|pin|${lot.id}`) % measures.length].i;
  return raws.map((r, i): IpqcItem => {
    const ordinal = i + 1;
    const base = { id: lot.id * 100 + ordinal, ordinal, stt: r.key, name: r.name, tool: null };
    if (r.confirm || (r.lsl == null && r.usl == null)) {
      return { ...base, type: 'check', stdText: r.specText ?? null, unit: null, nominal: null, lsl: null, usl: null, verdict: 'OK', readings: [] };
    }
    const lsl = r.lsl ?? null;
    const usl = r.usl ?? null;
    const lo = lsl ?? 0;
    const hi = usl ?? (lsl ?? 0) * 2;
    const gen: Dim = { id: ordinal, code: r.key, name: r.name, unit: r.unit ?? '', nominal: (lo + hi) / 2, tol: (hi - lo) / 2, lsl: lo, usl: hi };
    const flag: LotResult = i === flagged ? lot.result : 'ok';
    const readings = samplesOf(`pin15tl|${lot.id}`, gen, REAL_PIN_READS, flag);
    return {
      ...base,
      type: 'dim',
      stdText: r.specText ?? null,
      unit: r.unit ?? null,
      nominal: r.nominal ?? null,
      lsl,
      usl,
      verdict: V[worst(readings.map((v) => judge(v, lsl ?? -Infinity, usl ?? Infinity)))],
      readings,
    };
  });
}
