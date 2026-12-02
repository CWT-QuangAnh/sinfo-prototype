// ─── Dữ liệu mẫu — master: NCC, khách hàng, linh kiện IQC, sản phẩm OQC, máy IPQC ──
//
// Tên NCC / mã linh kiện là MẪU (không phải dữ liệu thật của nhà máy), TRỪ vài mã thật dùng cho Phase 2
// (src/phase2/data/real.json): NCC SUNPLA + 2 linh kiện IQC. OQC chỉ còn MCA 15TL thật của Brother.

import { hash, r01, round } from './seed';
import REAL from '@/phase2/data/real.json';
import { moldSeedsOf } from '@/phase2/data/moldSeed';

export const SUPPLIERS = [
  { id: 1, code: 'TPH', name: 'Tân Phát' },
  { id: 2, code: 'HLG', name: 'Hoàng Long' },
  { id: 3, code: 'SWV', name: 'Seiwa VN' },
  { id: 4, code: 'MKH', name: 'Minh Khang' },
  { id: 5, code: 'NTP', name: 'Nam Tiến Precision' },
  { id: 6, code: 'SUNPLA', name: 'SUNPLA' },
];

export const CUSTOMERS = [
  { id: 1, code: 'CANON', name: 'CANON' },
  { id: 2, code: 'KYOCERA', name: 'KYOCERA' },
  { id: 3, code: 'BROTHER', name: 'BROTHER' },
  { id: 4, code: 'PFU', name: 'PFU' },
];

export type Dim = {
  id: number;
  code: string;
  name: string;
  unit: string;
  nominal: number;
  tol: number;
  lsl: number;
  usl: number;
};

export type IqcComponent = {
  id: number;
  code: string;
  name: string;
  supplierId: number;
  type: 'CAV' | 'LOTNO';
  cavCount: number;
  /** Số CAV khắc trên khuôn (mã mẫu: 1..cavCount; mã thật SUNPLA: theo file NCC, vd #9–#16). */
  cavIds: number[];
  missingCavs: number[];
  dims: Dim[];
};

const DIM_NAMES = ['Đường kính ngoài', 'Đường kính trong', 'Chiều cao', 'Chiều rộng', 'Chiều dài', 'Độ dày', 'Bước chân pin'];

const PARTS: [string, string][] = [
  ['PIN-0412', 'PIN TERMINAL'],
  ['BOB-1180', 'BOBBIN'],
  ['HSG-2207', 'HOUSING'],
  ['SPR-0957', 'SPRING PLATE'],
  ['CAP-3021', 'END CAP'],
  ['SFT-0830', 'SHAFT'],
  ['RTC-1502', 'ROTOR CORE'],
  ['BSH-0619', 'BUSHING'],
  ['WSH-0233', 'WASHER'],
  ['GER-1744', 'GEAR'],
  ['STR-2610', 'STATOR YOKE'],
  ['BRK-0905', 'BRACKET'],
  ['CVR-1318', 'COVER'],
  ['CLR-0472', 'COLLAR'],
  ['HUB-2051', 'HUB'],
  ['PLT-1126', 'ARMATURE PLATE'],
];

/** 6 mã đang sản xuất thiếu Cav. */
const MISSING_CAV: Record<string, number[]> = {
  'HSG-2207': [3],
  'CAP-3021': [6, 7],
  'RTC-1502': [2],
  'GER-1744': [5],
  'CVR-1318': [8],
  'HUB-2051': [1, 4],
};

let dimSeq = 1;
function dimsFor(code: string): Dim[] {
  const n = 3 + (hash(`n|${code}`) % 3);
  return DIM_NAMES.slice()
    .sort((a, b) => hash(`${a}|${code}`) - hash(`${b}|${code}`))
    .slice(0, n)
    .map((name, i) => {
      const nominal = round(1 + r01(`nom|${name}|${code}`) * 24, 2);
      const tol = [0.02, 0.03, 0.05, 0.1][hash(`tol|${name}|${code}`) % 4];
      return { id: dimSeq++, code: String(i + 1), name, unit: 'mm', nominal, tol, lsl: round(nominal - tol), usl: round(nominal + tol) };
    });
}

const FAKE_IQC: IqcComponent[] = PARTS.map(([code, name], i) => {
  const missing = MISSING_CAV[code] ?? [];
  const type = missing.length > 0 || hash(`t|${code}`) % 3 !== 0 ? 'CAV' : 'LOTNO';
  const cavCount = type === 'CAV' ? (missing.length ? 8 : [2, 4, 8][hash(`c|${code}`) % 3]) : 0;
  return {
    id: i + 1,
    code,
    name,
    // 5 NCC mẫu đầu (SUNPLA thêm sau chỉ có mã thật) — giữ nguyên NCC của các mã mẫu.
    supplierId: SUPPLIERS[i % 5].id,
    type,
    cavCount,
    cavIds: Array.from({ length: cavCount }, (_, k) => k + 1),
    missingCavs: missing,
    dims: dimsFor(code),
  };
});

/** Linh kiện IQC thật (SUNPLA): kích thước = hạng mục có cả giới hạn trên + dưới của báo cáo nhập kho thật.
 *  CAV theo khuôn (cột "CAV No." của file NCC thật, phase2/data/moldSeed.ts). */
const REAL_IQC: IqcComponent[] = REAL.iqcParts.map((p, i) => {
  const cavIds = moldSeedsOf(p.code)[0]?.cavs ?? [];
  return {
  id: FAKE_IQC.length + i + 1,
  code: p.code,
  name: p.name,
  supplierId: 6,
  type: cavIds.length ? ('CAV' as const) : ('LOTNO' as const),
  cavCount: cavIds.length,
  cavIds,
  missingCavs: [],
  dims: p.items
    .filter((it) => it.kind === 'measure' && it.lsl != null && it.usl != null)
    .map((it) => {
      const lsl = it.lsl as number;
      const usl = it.usl as number;
      return { id: dimSeq++, code: it.no, name: it.name, unit: it.unit || 'mm', nominal: it.nominal ?? round((lsl + usl) / 2, 4), tol: round((usl - lsl) / 2, 4), lsl, usl };
    }),
  };
});

export const IQC_COMPONENTS: IqcComponent[] = [...FAKE_IQC, ...REAL_IQC];

export const supplierById = (id: number) => SUPPLIERS.find((s) => s.id === id)!;

// ─── OQC: sản phẩm (mã clutch) ───────────────────────────────────────────────

export type OqcItem = {
  seq: number;
  group: string | null;
  name: string;
  type: 'DIM' | 'CHECK';
  method: string;
  spec: string;
  dim?: Dim;
};

export type OqcProduct = {
  id: number;
  code: string;
  customerPartNo: string;
  model: string;
  name: string;
  customerCode: string;
  items: OqcItem[];
};

/** Quy cách chữ của phiếu Brother → giới hạn số ("23.5±0.15", "364+20/0", "φ27.14 0/-0.1", "192Ω±10％", "0.00294 Nm trở xuống"). */
export function parseSpecLimits(spec: string): { nominal: number | null; lsl: number | null; usl: number | null; unit: string } | null {
  const s = spec.replace(/[φΦØ]/g, '').replace(/^R\s+/, '').replace(/％/g, '%').trim();
  const unit = /Ω/.test(s) ? 'Ω' : /Nm/.test(s) ? 'N·m' : 'mm';
  const n = (x: string) => Number(x.replace(',', '.'));
  let m = s.match(/^([\d.]+)\s*Ω?\s*±\s*([\d.]+)\s*%$/);
  if (m) {
    const d = (n(m[1]) * n(m[2])) / 100;
    return { nominal: n(m[1]), lsl: round(n(m[1]) - d, 6), usl: round(n(m[1]) + d, 6), unit };
  }
  m = s.match(/^([\d.]+)\s*±\s*([\d.]+)$/);
  if (m) return { nominal: n(m[1]), lsl: round(n(m[1]) - n(m[2]), 6), usl: round(n(m[1]) + n(m[2]), 6), unit };
  m = s.match(/^([\d.]+)\s*([+-]?[\d.]+)\s*\/\s*([+-]?[\d.]+)$/);
  if (m) {
    const [a, b] = [n(m[2]), n(m[3])];
    return { nominal: n(m[1]), lsl: round(n(m[1]) + Math.min(a, b), 6), usl: round(n(m[1]) + Math.max(a, b), 6), unit };
  }
  m = s.match(/^([\d.]+)\s*(?:Nm)?\s*trở xuống$/);
  if (m) return { nominal: null, lsl: null, usl: n(m[1]), unit };
  m = s.match(/^([\d.]+)\s*(?:Nm|MΩ)?\s*trở lên$/);
  if (m) return { nominal: null, lsl: n(m[1]), usl: null, unit };
  return null;
}

/** MCA 15TL (Brother) thật — mã OQC duy nhất (đã bỏ 10 mã CL- mẫu): 25 hạng mục của phiếu xuất hàng;
 *  hạng mục ghi số trên phiếu = DIM, còn lại = CHECK. */
const B = REAL.oqcBrother;
const BROTHER_OQC: OqcProduct = {
  id: 1,
  code: B.code,
  customerPartNo: B.customerPartNo,
  model: B.model,
  name: B.name,
  customerCode: 'BROTHER',
  items: B.items.map((it): OqcItem => {
    const lim = it.numeric ? parseSpecLimits(it.spec) : null;
    const group = it.no <= 9 ? 'Ngoại quan' : it.no <= 18 ? 'Kích thước' : 'Đặc tính';
    if (!lim) return { seq: it.no, group, name: it.name, type: 'CHECK', method: it.method, spec: it.spec };
    const lsl = lim.lsl ?? 0;
    const usl = lim.usl ?? round((lim.lsl ?? 0) * 2, 6);
    const dim: Dim = { id: dimSeq++, code: String(it.no), name: it.name, unit: lim.unit, nominal: lim.nominal ?? round((lsl + usl) / 2, 6), tol: round((usl - lsl) / 2, 6), lsl, usl };
    return { seq: it.no, group, name: it.name, type: 'DIM', method: it.method, spec: it.spec, dim };
  }),
};

export const OQC_PRODUCTS: OqcProduct[] = [BROTHER_OQC];

export const customerByCode = (code: string) => CUSTOMERS.find((c) => c.code === code)!;

// ─── IPQC: máy ───────────────────────────────────────────────────────────────

export type IpqcMachineId = 'JAM' | 'COIL' | 'WELD' | 'PIN' | 'ASSY' | 'TAPE';

/** Số phiếu / ngày làm việc theo máy và tỉ lệ (‰) NG / △. */
export const IPQC_MACHINES: { id: IpqcMachineId; perDay: number; ngPm: number; warnPm: number }[] = [
  { id: 'JAM', perDay: 12, ngPm: 3, warnPm: 14 },
  { id: 'COIL', perDay: 11, ngPm: 10, warnPm: 22 },
  { id: 'WELD', perDay: 10, ngPm: 0, warnPm: 8 },
  { id: 'PIN', perDay: 12, ngPm: 7, warnPm: 17 },
  { id: 'ASSY', perDay: 9, ngPm: 8, warnPm: 0 },
  { id: 'TAPE', perDay: 11, ngPm: 0, warnPm: 0 },
];
