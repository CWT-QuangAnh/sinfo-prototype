// ─── Phase 2 — kho dữ liệu trong bộ nhớ trình duyệt ──────────────────────────
//
// Phiếu kiểm tra, đối sách, tài liệu 4M, số đo NCC, quy tắc AQL. Tải lại trang (F5) → về dữ liệu dựng sẵn,
// giống mock của Phase 1. Phiếu duyệt xong được đẩy sang Phase 1 thành một lô (bridge.ts).

import dayjs from 'dayjs';
import { create } from 'zustand';
import { hash, noise, round } from '@/mock/data/seed';
import { useAuthStore, type UserProfile } from '@/store/auth';
import { DEMO_USERS } from '@/mock/handlers/auth';
import { PRODUCTS, productById, productForSheet } from './data/catalog';
import REAL from './data/real.json';
import { DEFAULT_AQL, aqlStateOf, decimalsOf, samplePlan, samplesFor, type AqlRules } from './logic';
import type { Approval, CavMissing, CellTrace, CellValue, Countermeasure, Doc4M, NccData, P2Item, P2Product, P2Sheet } from './types';
import { pushToPhase1 } from './bridge';
import { activeCavsOf, autoAssignCavs, cavCoverage, moldFor, useMolds } from './molds';
import { toolMatchesType } from './devices';

// ─── Vai trò ─────────────────────────────────────────────────────────────────

export type P2Role = 'admin' | 'manager' | 'leader' | 'operator' | 'viewer';

export const roleOf = (u: UserProfile | null | undefined): P2Role =>
  !u ? 'viewer'
    : u.role === 'ADMIN' ? 'admin'
    : u.role === 'QC_MANAGER' ? 'manager'
    : u.role === 'QC_LEADER' ? 'leader'
    : u.role === 'OPERATOR' ? 'operator'
    : 'viewer';

export const isLead = (r: P2Role) => r === 'admin' || r === 'manager' || r === 'leader';

export const displayName = (username: string) => DEMO_USERS[username]?.fullName ?? username;

/** Người dùng được giao phiếu (Operator + Leader). */
export const ASSIGNABLE = ['operator', 'leader'];

// ─── Sinh số đo giả lập trong spec (F9 / phiếu demo) ─────────────────────────

export function simulateValue(item: P2Item, seed: string, mode: 'ok' | 'ng' = 'ok'): CellValue {
  if (item.kind === 'confirm') return mode === 'ng' ? 'NG' : 'OK';
  const { lsl, usl, nominal } = item;
  const d = decimalsOf(item);
  const lo = lsl ?? (usl != null ? 0 : (nominal ?? 0));
  const hi = usl ?? (lsl != null ? lsl * 1.6 : (nominal ?? 1));
  const center = lsl != null && usl != null ? (lsl + usl) / 2 : usl != null ? usl * 0.35 : (lo + hi) / 2;
  const half = (hi - lo) / 2;
  if (mode === 'ng') return round(usl != null ? usl + Math.max(half * 0.12, 10 ** -d) : lo - half * 0.12, d);
  return round(center + noise(seed) * 1.1 * half, d);
}

// ─── Mã phiếu ────────────────────────────────────────────────────────────────

const codeBase = (p: P2Product) => p.code.split(' · ')[0];

function nextCode(sheets: P2Sheet[], p: P2Product, date: string): string {
  const ymd = dayjs(date).format('YYMMDD');
  const n = sheets.filter((s) => s.code.includes(`-${ymd}-`)).length + 1;
  return `PKT-${codeBase(p)}${p.model && p.type === 'IPQC' ? `-${p.model}` : ''}-${ymd}-${String(n).padStart(2, '0')}`;
}

type Counts = Pick<P2Sheet, 'sampleCount' | 'dimCount' | 'visualCount'>;

/** Mã IQC có khuôn trong sổ khuôn → phiếu ghi CAV cho từng mẫu. */
export const hasMold = (p: Pick<P2Product, 'type' | 'code'>) =>
  p.type === 'IQC' && useMolds.getState().molds.some((m) => m.partCode === codeBase(p as P2Product));

/** Ô trống cho từng hạng mục — mỗi hạng mục đúng số mẫu của nó (ngoại quan / kích thước). */
const emptyGrid = (p: P2Product, c: Counts) => ({
  values: Object.fromEntries(p.items.map((it) => [it.key, Array<CellValue>(samplesFor(c, it)).fill(null)])),
  sources: Object.fromEntries(p.items.map((it) => [it.key, Array<'device' | 'manual' | null>(samplesFor(c, it)).fill(null)])),
  cavs: hasMold(p) ? Array<number | null>(c.sampleCount).fill(null) : undefined,
});

/** Số mẫu IQC theo bảng SMTV: kích thước + ngoại quan; phiếu ghi số lớn hơn. */
const iqcCounts = (dim: number, visual: number): Counts => ({ dimCount: dim, visualCount: visual, sampleCount: Math.max(dim, visual) });

// ─── Phiếu demo dựng sẵn ─────────────────────────────────────────────────────

function seedSheets(): P2Sheet[] {
  const now = dayjs();
  const at = (h: number, m = 0) => now.hour(h).minute(m).second(0).toISOString();
  const yesterday = (h: number) => now.subtract(1, 'day').hour(h).minute(10).toISOString();
  const out: P2Sheet[] = [];
  const add = (p: P2Product, s: Partial<P2Sheet> & { sampleCount: number }) => {
    const grid = emptyGrid(p, s);
    const sheet: P2Sheet = {
      id: out.length + 1,
      code: nextCode(out, p, s.createdAt ?? now.toISOString()),
      productId: p.id,
      lotNo: '',
      qty: 1000,
      status: 'waiting',
      createdBy: 'leader',
      assignee: 'operator',
      createdAt: now.toISOString(),
      ncc: null,
      note: '',
      approvals: [],
      countermeasures: {},
      docs4m: [],
      demo: true,
      items: p.items,
      formVersion: p.formVersion,
      ...grid,
      ...s,
    };
    out.push(sheet);
    return sheet;
  };
  const fill = (sheet: P2Sheet, p: P2Product, items: P2Item[]) => {
    for (const it of items) {
      for (let k = 0; k < samplesFor(sheet, it); k++) {
        sheet.values[it.key][k] = simulateValue(it, `${k}|${sheet.code}|${it.key}`);
        sheet.sources[it.key][k] = it.kind === 'measure' && it.tool ? 'device' : 'manual';
      }
    }
    void p;
  };

  // 1 · IQC thật SUNPLA H07A13000011 — đang đo, đã nhập file số đo NCC (DIMENSION DATA thật).
  const jshaft = PRODUCTS.find((p) => p.code === 'H07A13000011')!;
  const nccRec = REAL.ncc.H07A13000011.at(-1)!;
  const plan1 = samplePlan(DEFAULT_AQL, 'normal', 30000);
  const s1 = add(jshaft, {
    lotNo: dayjs(nccRec.produced).format('YYYY.MM.DD'),
    qty: 30000,
    ...iqcCounts(plan1.dimension, plan1.visual),
    aqlLevel: 'normal',
    status: 'measuring',
    createdAt: at(8, 5),
    ncc: { fileName: nccRec.file, measured: nccRec.measured, produced: nccRec.produced, points: nccRec.points, cavs: nccRec.cavs, importedBy: 'operator', importedAt: at(8, 6) },
  });
  fill(s1, jshaft, jshaft.items.slice(0, 5));
  // Mẫu đã lấy ở CAV #9–#15, chưa có mẫu CAV #16 → demo cảnh báo thiếu CAV khi hoàn thành.
  if (s1.cavs) s1.cavs = autoAssignCavs(s1.cavs, [9, 10, 11, 12, 13, 14, 15]);

  // 2 · IQC thật SUNPLA K17A13097020 — Leader giao, chờ đo (có hướng dẫn đo theo hạng mục).
  const nail = PRODUCTS.find((p) => p.code === 'K17A13097020')!;
  const plan2 = samplePlan(DEFAULT_AQL, 'tightened', 12000);
  add(nail, { lotNo: dayjs().format('YYYY.MM.DD'), qty: 12000, ...iqcCounts(plan2.dimension, plan2.visual), aqlLevel: 'tightened', createdAt: at(8, 20) });

  // 3 · OQC thật Brother MCA 15TL — số đo thật lô 260929, Leader đã duyệt, chờ Manager.
  const mca = PRODUCTS.find((p) => p.code === REAL.oqcBrother.code)!;
  const s3 = add(mca, {
    lotNo: dayjs().subtract(1, 'day').format('YYMMDD'),
    qty: REAL.oqcBrother.realQty ?? 7200,
    sampleCount: 5,
    status: 'manager',
    createdAt: yesterday(9),
    completedAt: yesterday(11),
    note: `Số đo thật của phiếu xuất hàng Brother lô ${REAL.oqcBrother.realLot}`,
  });
  const realVals = REAL.oqcBrother.realValues as Record<string, (number | string)[]>;
  for (const it of mca.items) {
    s3.values[it.key] = (realVals[it.key] ?? []).map((v) => (typeof v === 'number' ? v : v === 'NG' ? 'NG' : 'OK'));
    s3.sources[it.key] = s3.values[it.key].map(() => (it.kind === 'measure' ? 'device' : 'manual'));
  }
  s3.approvals = [
    { step: 'complete', action: 'submit', by: 'operator', at: yesterday(11) },
    { step: 'leader', action: 'approve', by: 'leader', at: yesterday(14) },
  ];

  // 4 · IPQC thật — chèn pin bobbin 15TL, chờ đo.
  const pin = PRODUCTS.find((p) => p.id === 'ipqc-PIN-H09A18000004-15TL')!;
  add(pin, { lotNo: `${dayjs().format('YYMMDD')}-A`, qty: 2400, sampleCount: 5, createdAt: at(7, 45) });

  // 5 · IQC thật SUNPLA K17A13097020 — lô khác, đo xong có NG, chờ Leader duyệt → demo ghi đối sách.
  const hsg = nail;
  const plan5 = samplePlan(DEFAULT_AQL, 'normal', 8000);
  const s5 = add(hsg, { lotNo: dayjs().subtract(1, 'day').format('YYYY.MM.DD'), qty: 8000, ...iqcCounts(plan5.dimension, plan5.visual), aqlLevel: 'normal', status: 'leader', createdAt: at(7, 30), completedAt: at(9, 40) });
  fill(s5, hsg, hsg.items);
  if (s5.cavs) s5.cavs = autoAssignCavs(s5.cavs, [5, 6, 7, 8]);
  const ngItem = hsg.items.find((it) => it.kind === 'measure')!;
  s5.values[ngItem.key][hash(s5.code) % plan5.dimension] = simulateValue(ngItem, s5.code, 'ng');
  s5.approvals = [{ step: 'complete', action: 'submit', by: 'operator', at: at(9, 40) }];

  // 6 · Demo thiết bị thật U-WAVE (thước cặp): K17A13097020 đang đo, mọi hạng mục đã có số trừ cột đo bằng
  //     thước cặp (VC: #1, #5) → chọn ô đầu cột VC, bấm DATA trên thiết bị.
  const plan6 = samplePlan(DEFAULT_AQL, 'reduced', 3000);
  const s6 = add(nail, {
    lotNo: dayjs().format('YYYY.MM.DD'),
    qty: 3000,
    ...iqcCounts(plan6.dimension, plan6.visual),
    aqlLevel: 'reduced',
    status: 'measuring',
    createdAt: at(8, 40),
    note: 'Demo thiết bị thật: cột #1 và #5 (VC — thước cặp) để trống, đo bằng U-WAVE 0610038597 (bấm DATA)',
  });
  fill(s6, nail, nail.items.filter((it) => !toolMatchesType(it.tool, 'caliper')));
  if (s6.cavs) s6.cavs = autoAssignCavs(s6.cavs, [5, 6, 7, 8]);

  return out;
}

// ─── Store ───────────────────────────────────────────────────────────────────

interface P2State {
  sheets: P2Sheet[];
  aql: AqlRules;
  aqlUpdated: { by: string; at: string } | null;
  createSheet: (input: { productId: string; lotNo: string; qty: number; sampleCount: number; dimCount?: number; visualCount?: number; aqlLevel?: string; assignee: string; note: string; ncc: NccData | null }) => P2Sheet;
  setValue: (sheetId: number, itemKey: string, index: number, value: CellValue, source: 'device' | 'manual', device?: string) => void;
  /** "Đo lại ô này": lần đo hiện tại chuyển sang "các lần đo trước", ô trống chờ đo lại; lý do gắn vào lần đo mới. */
  remeasure: (sheetId: number, itemKey: string, index: number, reason: string) => void;
  start: (sheetId: number) => void;
  /** `cavMissing` = khai báo CAV không có mẫu (bắt buộc khi khuôn còn CAV đang chạy chưa có mẫu). */
  complete: (sheetId: number, cavMissing?: Omit<CavMissing, 'by' | 'at'> | null) => void;
  setCav: (sheetId: number, index: number, cav: number | null) => void;
  /** Chia CAV cho các mẫu chưa chọn (lần lượt qua CAV đang chạy). */
  autoCavs: (sheetId: number) => void;
  approve: (sheetId: number, note?: string) => void;
  returnSheet: (sheetId: number, note: string) => void;
  setCountermeasure: (sheetId: number, itemKey: string, cm: Omit<Countermeasure, 'by' | 'at'>) => void;
  addDoc4m: (sheetId: number, doc: Omit<Doc4M, 'id' | 'by' | 'at'>) => void;
  removeDoc4m: (sheetId: number, docId: number) => void;
  setNcc: (sheetId: number, ncc: NccData | null) => void;
  setAql: (rules: AqlRules) => void;
}

const me = () => useAuthStore.getState().user?.username ?? 'operator';
const nowIso = () => new Date().toISOString();

/**
 * Truy xuất của một ô. Ô có số từ phiếu dựng sẵn (chưa ghi truy xuất) → suy ra: người đo của phiếu, lúc phiếu
 * hoàn thành / tạo, nguồn theo dấu D / M.
 */
export function traceOf(s: P2Sheet, key: string, index: number): CellTrace | null {
  const t = s.trace?.[key]?.[index];
  if (t) return t;
  const value = s.values[key]?.[index] ?? null;
  if (value === null) return null;
  return { current: { value, by: s.assignee, at: s.completedAt ?? s.createdAt, source: s.sources[key]?.[index] ?? 'manual' }, replaced: [] };
}

export const useP2 = create<P2State>((set, get) => {
  const patch = (id: number, fn: (s: P2Sheet) => P2Sheet) =>
    set((st) => ({ sheets: st.sheets.map((s) => (s.id === id ? fn(s) : s)) }));
  const log = (s: P2Sheet, a: Omit<Approval, 'by' | 'at'>): Approval[] => [...s.approvals, { ...a, by: me(), at: nowIso() }];

  return {
    sheets: seedSheets(),
    aql: DEFAULT_AQL,
    aqlUpdated: null,

    createSheet: (input) => {
      const p = productById(input.productId)!;
      const sheets = get().sheets;
      const now = nowIso();
      const sheet: P2Sheet = {
        id: Math.max(0, ...sheets.map((s) => s.id)) + 1,
        code: nextCode(sheets, p, now),
        productId: p.id,
        lotNo: input.lotNo,
        qty: input.qty,
        sampleCount: input.sampleCount,
        dimCount: input.dimCount,
        visualCount: input.visualCount,
        aqlLevel: input.aqlLevel,
        status: input.assignee === me() ? 'measuring' : 'waiting',
        createdBy: me(),
        assignee: input.assignee,
        createdAt: now,
        ncc: input.ncc,
        note: input.note,
        approvals: [],
        countermeasures: {},
        docs4m: [],
        // Giữ hạng mục của phiên bản checksheet form hiện tại — sửa form sau không đổi phiếu này.
        items: p.items,
        formVersion: p.formVersion,
        ...emptyGrid(p, input),
      };
      set({ sheets: [sheet, ...sheets] });
      return sheet;
    },

    setValue: (id, key, index, value, source, device) =>
      patch(id, (s) => {
        const values = { ...s.values, [key]: s.values[key].map((v, i) => (i === index ? value : v)) };
        const sources = { ...s.sources, [key]: s.sources[key].map((v, i) => (i === index ? (value === null ? null : source) : v)) };
        // Truy xuất: ghi người đo, thời điểm, nguồn; ô đang chờ đo lại thì gắn lý do vào lần đo mới.
        const cells = [...(s.trace?.[key] ?? Array<CellTrace | null>(s.values[key].length).fill(null))];
        const prev = cells[index];
        cells[index] =
          value === null
            ? prev && prev.replaced.length > 0 ? { current: null, replaced: prev.replaced, pendingReason: prev.pendingReason } : null
            : {
                current: { value, by: me(), at: nowIso(), source, ...(source === 'device' && device ? { device } : {}), ...(prev?.pendingReason ? { reason: prev.pendingReason } : {}) },
                replaced: prev?.replaced ?? [],
              };
        return { ...s, values, sources, trace: { ...s.trace, [key]: cells }, status: s.status === 'waiting' ? 'measuring' : s.status };
      }),

    remeasure: (id, key, index, reason) =>
      patch(id, (s) => {
        const old = traceOf(s, key, index);
        if (!old?.current) return s;
        const cells = [...(s.trace?.[key] ?? Array<CellTrace | null>(s.values[key].length).fill(null))];
        cells[index] = { current: null, replaced: [old.current, ...old.replaced], pendingReason: reason };
        return {
          ...s,
          values: { ...s.values, [key]: s.values[key].map((v, i) => (i === index ? null : v)) },
          sources: { ...s.sources, [key]: s.sources[key].map((v, i) => (i === index ? null : v)) },
          trace: { ...s.trace, [key]: cells },
        };
      }),

    start: (id) => patch(id, (s) => (s.status === 'waiting' ? { ...s, status: 'measuring' } : s)),

    complete: (id, cavMissing) =>
      patch(id, (s) => ({
        ...s,
        status: 'leader',
        completedAt: nowIso(),
        cavMissing: cavMissing ? { ...cavMissing, by: me(), at: nowIso() } : null,
        approvals: log(s, { step: 'complete', action: 'submit' }),
      })),

    setCav: (id, index, cav) => patch(id, (s) => (s.cavs ? { ...s, cavs: s.cavs.map((c, i) => (i === index ? cav : c)) } : s)),

    autoCavs: (id) =>
      patch(id, (s) => {
        const p = productForSheet(s);
        const mold = p && s.cavs ? moldFor(useMolds.getState().molds, codeBase(p), s.cavs) : undefined;
        return mold && s.cavs ? { ...s, cavs: autoAssignCavs(s.cavs, activeCavsOf(mold)) } : s;
      }),

    approve: (id, note) => {
      const s = get().sheets.find((x) => x.id === id)!;
      if (s.status === 'leader') {
        patch(id, (x) => ({ ...x, status: 'manager', approvals: log(x, { step: 'leader', action: 'approve', note }) }));
        return;
      }
      if (s.status !== 'manager') return;
      const approved: P2Sheet = { ...s, status: 'approved', approvals: log(s, { step: 'manager', action: 'approve', note }) };
      // Cộng lô vào tuổi thọ khuôn (shot = SL ÷ số CAV đang chạy) — thay cho sổ khuôn Excel nhà máy gõ tay.
      const prod = productForSheet(s);
      const molds = useMolds.getState();
      const mold = prod && s.cavs ? moldFor(molds.molds, codeBase(prod), s.cavs) : undefined;
      if (mold) {
        const use = molds.consume(mold.id, {
          sheetId: s.id,
          sheetCode: s.code,
          lotNo: s.lotNo,
          qty: s.qty,
          by: me(),
          at: nowIso(),
          stopped: s.cavMissing?.stopped ? s.cavMissing.cavs : [],
          resumed: cavCoverage(s, mold).resumed,
        });
        if (use) approved.moldUsage = { moldId: mold.id, moldCode: mold.moldCode, activeCavs: use.activeCavs, shots: use.shots, ratioBefore: use.ratioBefore, ratioAfter: use.ratioAfter };
      }
      approved.phase1LotId = pushToPhase1(approved, prod);
      patch(id, () => approved);
    },

    returnSheet: (id, note) =>
      patch(id, (s) => ({
        ...s,
        status: 'measuring',
        returned: true,
        approvals: log(s, { step: s.status === 'manager' ? 'manager' : 'leader', action: 'return', note }),
      })),

    setCountermeasure: (id, key, cm) =>
      patch(id, (s) => ({ ...s, countermeasures: { ...s.countermeasures, [key]: { ...cm, by: me(), at: nowIso() } } })),

    addDoc4m: (id, doc) =>
      patch(id, (s) => ({ ...s, docs4m: [...s.docs4m, { ...doc, id: Math.max(0, ...s.docs4m.map((d) => d.id)) + 1, by: me(), at: nowIso() }] })),

    removeDoc4m: (id, docId) => patch(id, (s) => ({ ...s, docs4m: s.docs4m.filter((d) => d.id !== docId) })),

    setNcc: (id, ncc) => patch(id, (s) => ({ ...s, ncc })),

    setAql: (rules) => set({ aql: rules, aqlUpdated: { by: me(), at: nowIso() } }),
  };
});

/** Mức kiểm + số mẫu gợi ý của lô tới (IQC). */
export function suggestSampling(p: P2Product, qty: number, rules: AqlRules) {
  // Mã IQC thêm mới (chưa có lô lịch sử): lô đầu của khuôn mới → mức Kỹ.
  if (p.type === 'IQC' && p.phase1.kind === 'none') {
    const state = { steps: [], next: 'tightened' as const, streak: 0, exemptReady: false, toNext: rules.tightenedToNormal };
    return { state, plan: samplePlan(rules, 'tightened', qty) };
  }
  if (p.phase1.kind !== 'iqc') return null;
  const state = aqlStateOf(p.phase1.componentId, rules);
  return { state, plan: samplePlan(rules, state.next, qty) };
}
