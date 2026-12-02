// ─── Phase 2 — danh mục mã hàng ──────────────────────────────────────────────
//
// Nguồn: master mock của Phase 1 (src/mock/data/master.ts + ipqcDetail.ts) — cùng NCC, khách hàng,
// linh kiện, spec kích thước mà màn Phase 1 đang hiện. Chỉ 4 mã là dữ liệu thật của khách (real.json):
//   IQC H07A13000011 · K17A13097020 (SUNPLA) · OQC D16A18097011 (Brother) · IPQC H09A18000004 chèn pin 15TL.

import {
  CUSTOMERS,
  IQC_COMPONENTS,
  OQC_PRODUCTS,
  parseSpecLimits,
  supplierById,
  type Dim,
} from '@/mock/data/master';
import { IPQC_SKUS, ipqcFormCode, ipqcFormItems } from '@/mock/data/ipqcDetail';
import type { IpqcMachine } from '@/api/ipqc/types';
import { create } from 'zustand';
import { useAuthStore } from '@/store/auth';
import REAL from './real.json';
import type { P2Item, P2Product, P2Sheet, ProductForm } from '../types';

const REAL_IQC = new Map(REAL.iqcParts.map((p) => [p.code, p]));
type TplCells = { sheet: string; direction: 'vertical' | 'horizontal' | null; items: { cell: string | null; blockEnd: string | null }[]; header: { source: string; valueCell: string }[] } | null;
const REAL_TEMPLATES = REAL.templates as Record<string, { key: string; file: string; fileName: string; cells: TplCells }>;

const fmt = (v: number) => String(Number(v.toFixed(6)));
const specOfDim = (d: Dim) => {
  const up = Number((d.usl - d.nominal).toFixed(6));
  const lo = Number((d.lsl - d.nominal).toFixed(6));
  return up === -lo ? `${fmt(d.nominal)} ±${fmt(up)}` : `${fmt(d.nominal)} +${fmt(up)}/${fmt(lo)}`;
};

const dimItem = (key: string, no: string, d: Dim, tool = ''): P2Item => ({
  key,
  no,
  name: d.name,
  spec: specOfDim(d),
  tool,
  kind: 'measure',
  nominal: d.nominal,
  lsl: d.lsl,
  usl: d.usl,
  unit: d.unit,
});

// ─── IQC ─────────────────────────────────────────────────────────────────────

const IQC_TOOLS = ['Thước cặp', 'Panme', 'Pin gauge', 'Đồng hồ so', 'Máy phóng đại'];

const iqcProducts: P2Product[] = IQC_COMPONENTS.map((c) => {
  const sup = supplierById(c.supplierId);
  const real = REAL_IQC.get(c.code);
  const items: P2Item[] = real
    ? real.items.map((it) => ({
        key: it.key,
        no: it.no,
        name: it.name,
        spec: it.spec,
        tool: it.tool,
        kind: it.kind as P2Item['kind'],
        nominal: it.nominal,
        lsl: it.lsl,
        usl: it.usl,
        unit: it.unit,
      }))
    : [
        ...c.dims.map((d, i) => dimItem(String(i + 1), d.code, d, IQC_TOOLS[(d.id + i) % IQC_TOOLS.length])),
        { key: 'va', no: 'VA', name: 'Ngoại quan', spec: 'Không bavia, nứt, trầy', tool: 'Mắt thường', kind: 'confirm', nominal: null, lsl: null, usl: null, unit: '' },
      ];
  return {
    id: `iqc-${c.id}`,
    code: c.code,
    name: c.name,
    type: 'IQC',
    partnerCode: sup.code,
    partnerName: sup.name,
    real: !!real,
    items,
    phase1: { kind: 'iqc', componentId: c.id },
    templateCode: real ? c.code : undefined,
    hasGuide: c.code === REAL.guide.part,
    defaultSamples: 5,
    formNo: real ? 'F01-Q-QC-PR-005' : null,
  };
});

// ─── OQC ─────────────────────────────────────────────────────────────────────

/** Vị trí balloon trên bản vẽ D16A18097011 (% khung ảnh), đặt tay theo kích thước tương ứng. */
const BROTHER_MARKERS: Record<number, { x: number; y: number }> = {
  1: { x: 88.5, y: 44.5 }, 2: { x: 87.5, y: 34.2 }, 3: { x: 26, y: 4.6 }, 7: { x: 4.0, y: 73.8 },
  10: { x: 44.6, y: 12.6 }, 11: { x: 58.2, y: 57.3 }, 12: { x: 19.4, y: 24.4 }, 13: { x: 83.6, y: 18.6 },
  14: { x: 66.2, y: 19.5 }, 15: { x: 34.4, y: 38.4 }, 16: { x: 37.6, y: 32.8 }, 17: { x: 59.9, y: 26.5 },
  18: { x: 14.4, y: 27.2 }, 19: { x: 4.0, y: 63.0 }, 20: { x: 4.0, y: 61.1 }, 21: { x: 4.0, y: 55.0 },
  22: { x: 4.0, y: 56.4 }, 23: { x: 4.0, y: 78.6 }, 24: { x: 4.0, y: 80.1 }, 25: { x: 62.4, y: 70.6 },
};

const oqcProducts: P2Product[] = OQC_PRODUCTS.map((p) => {
  const real = p.code === REAL.oqcBrother.code;
  const cus = CUSTOMERS.find((c) => c.code === p.customerCode)!;
  const items: P2Item[] = p.items.map((it) => {
    const base = { key: String(it.seq), no: String(it.seq), name: it.name, spec: it.spec, tool: it.method, marker: real ? BROTHER_MARKERS[it.seq] : undefined };
    if (it.type === 'CHECK' || !it.dim) return { ...base, kind: 'confirm', nominal: null, lsl: null, usl: null, unit: '' };
    // Mã thật: giới hạn 1 phía ("… trở xuống") giữ đúng 1 phía, không dùng LSL = 0 của Phase 1.
    const lim = real ? parseSpecLimits(it.spec) : null;
    return {
      ...base,
      kind: 'measure',
      nominal: lim ? lim.nominal : it.dim.nominal,
      lsl: lim ? lim.lsl : it.dim.lsl,
      usl: lim ? lim.usl : it.dim.usl,
      unit: it.dim.unit,
    };
  });
  return {
    id: `oqc-${p.id}`,
    code: real ? p.code : p.customerPartNo,
    name: p.name,
    type: 'OQC',
    partnerCode: cus.code,
    partnerName: cus.name,
    model: p.model,
    customerPartNo: real ? p.customerPartNo : p.code,
    real,
    items,
    phase1: { kind: 'oqc', productId: p.id },
    templateCode: real ? p.code : undefined,
    drawing: real ? 'p2/drawings/D16A18097011.jpg' : undefined,
    defaultSamples: 5,
    formNo: real ? REAL.oqcBrother.formNo : 'F01-Q-QC-PR-011',
  };
});

// ─── IPQC ────────────────────────────────────────────────────────────────────

const MACHINE_NAMES: Record<IpqcMachine, string> = {
  JAM: 'Máy dập Jam',
  COIL: 'Máy cuốn dây',
  WELD: 'Máy khò dây',
  PIN: 'Máy chèn pin',
  ASSY: 'Lắp ráp',
  TAPE: 'Dán băng dính',
};

const ipqcProducts: P2Product[] = (Object.keys(IPQC_SKUS) as IpqcMachine[]).flatMap((machine) =>
  IPQC_SKUS[machine].map(({ sku, model }): P2Product => ({
    id: `ipqc-${machine}-${sku}-${model}`,
    code: machine === 'TAPE' ? `TAPE-${model}` : `${sku} · ${model}`,
    name: `${MACHINE_NAMES[machine]} ${model}`,
    type: 'IPQC',
    partnerCode: machine,
    partnerName: MACHINE_NAMES[machine],
    model,
    real: false,
    items: ipqcFormItems(machine, model).map((it): P2Item =>
      it.dim
        ? dimItem(String(it.ordinal), String(it.ordinal), it.dim, it.tool ?? '')
        : { key: String(it.ordinal), no: String(it.ordinal), name: it.name, spec: it.std ?? '', tool: it.tool ?? '', kind: 'confirm', nominal: null, lsl: null, usl: null, unit: '' },
    ),
    phase1: { kind: 'ipqc', machine, sku, model },
    defaultSamples: 5,
    formNo: ipqcFormCode(machine),
  })),
);

const PIN = REAL.ipqcPin15tl;
const realPin: P2Product = {
  id: 'ipqc-PIN-H09A18000004-15TL',
  code: `${PIN.code} · ${PIN.model}`,
  name: PIN.name,
  type: 'IPQC',
  partnerCode: 'PIN',
  partnerName: MACHINE_NAMES.PIN,
  model: PIN.model,
  real: true,
  items: PIN.items.map((it) => ({
    key: it.key,
    no: it.key,
    name: it.name,
    spec: it.specText,
    tool: it.method || '',
    kind: it.confirm ? 'confirm' : 'measure',
    nominal: it.nominal ?? null,
    lsl: it.lsl ?? null,
    usl: it.usl ?? null,
    unit: it.unit ?? '',
  })),
  phase1: { kind: 'ipqc', machine: 'PIN', sku: PIN.code, model: PIN.model },
  templateCode: PIN.code,
  defaultSamples: 5,
  formNo: 'F07-G-QC-PR-008',
};

// ─── Tổng hợp ────────────────────────────────────────────────────────────────

/** Phase 2 chỉ dùng mã thật (quyết định 2026-11-30): 2 IQC SUNPLA, OQC MCA 15TL, IPQC chèn pin 15TL.
 *  Mã mẫu của Phase 1 vẫn nằm trong mock Phase 1 cho màn gốc, nhưng không tạo phiếu / SPC / AQL ở Phase 2. */
export const PRODUCTS: P2Product[] = [...iqcProducts.filter((p) => p.real), ...oqcProducts.filter((p) => p.real), realPin];

/** Mã mẫu Phase 1 (không dùng ở Phase 2) — giữ để tra cứu khi cần. */
export const MOCK_PRODUCTS: P2Product[] = [...iqcProducts.filter((p) => !p.real), ...ipqcProducts];

// Gắn checksheet form (file thật của khách + ô ghi số theo thứ tự hạng mục) và phiên bản 1 cho mã thật.
PRODUCTS.forEach((p, i) => {
  const t = p.templateCode ? REAL_TEMPLATES[p.templateCode] : undefined;
  const form: ProductForm | undefined = t
    ? { file: `/${t.file}`, fileName: t.fileName, sheet: t.cells?.sheet ?? null, direction: t.cells?.direction ?? null, header: t.cells?.header ?? [] }
    : undefined;
  PRODUCTS[i] = {
    ...p,
    items: p.items.map((it, k) => ({ ...it, cell: t?.cells?.items[k]?.cell ?? null, blockEnd: t?.cells?.items[k]?.blockEnd ?? null })),
    form,
    formVersion: 1,
    formHistory: [{ version: 1, by: 'system', at: '2026-11-29T08:00:00', note: 'Dựng từ file checksheet của khách', items: p.items.length }],
  };
});

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id);

/** Mã hàng với hạng mục theo phiên bản form của phiếu (phiếu giữ hạng mục lúc tạo). */
export function productForSheet(sheet: Pick<P2Sheet, 'productId' | 'items'>): P2Product {
  const p = productById(sheet.productId)!;
  return sheet.items ? { ...p, items: sheet.items } : p;
}

export const templateOf = (p: P2Product) => p.form;

// ─── Sửa danh mục: thêm mã từ checksheet Excel, sửa hạng mục (phiên bản form mới) ───
// PRODUCTS là mảng dùng chung; mỗi lần đổi thay object mới và tăng `version` để màn hình vẽ lại.

interface CatalogState {
  version: number;
  addProduct: (p: P2Product) => void;
  saveForm: (id: string, items: P2Item[], note: string, form?: ProductForm) => P2Product;
}

export const useCatalog = create<CatalogState>((set, get) => ({
  version: 0,
  addProduct: (p) => {
    PRODUCTS.push(p);
    set({ version: get().version + 1 });
  },
  saveForm: (id, items, note, form) => {
    const i = PRODUCTS.findIndex((p) => p.id === id);
    const cur = PRODUCTS[i];
    const version = (cur.formVersion ?? 1) + 1;
    const next: P2Product = {
      ...cur,
      items,
      form: form ?? cur.form,
      formVersion: version,
      formHistory: [...(cur.formHistory ?? []), { version, by: useAuthStore.getState().user?.username ?? '', at: new Date().toISOString(), note, items: items.length }],
    };
    PRODUCTS[i] = next;
    set({ version: get().version + 1 });
    return next;
  },
}));

/** Danh sách mã + vẽ lại khi danh mục đổi. */
export function useProducts(): P2Product[] {
  useCatalog((s) => s.version);
  return [...PRODUCTS];
}

export { MACHINE_NAMES };
