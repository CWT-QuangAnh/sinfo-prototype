// ─── Mock API — Master Data (đọc + thêm / sửa / xoá) ──────────────────────────
//
// Phục vụ mọi endpoint trong `src/api/master/*`: NCC, khách hàng, linh kiện, line, nhóm hàng,
// loại lỗi, nhân viên, mã IPQC, linh kiện IQC, sản phẩm OQC. Dữ liệu giữ trong bộ nhớ (mảng cấp
// module) → thêm / sửa / xoá còn nguyên đến khi tải lại trang.
//
// - Danh sách: lọc `q` (mã / tên), `status`, cùng bộ lọc riêng (causeGroup, machine, supplierId…),
//   cắt trang bằng `paged` (FK select gọi `page=0&size=500&status=ACTIVE`).
// - Sửa: kiểm tra `version` (optimistic lock) → lệch thì 409 OPTIMISTIC_LOCK; khớp thì +1.
// - Trùng mã → 409 DUPLICATE_CODE. Thiếu trường bắt buộc → 422 VALIDATION_ERROR.
//   Lưu ý: adapter chỉ trả code + message (không có `details[]` theo trường) — các form chỉ hiển
//   thị `err.message` nên đủ dùng.
// - Xoá: bỏ hẳn khỏi danh sách (màn cấu hình không hiển thị cột trạng thái).

import type { Category, CategoryCreate, CategoryUpdate } from '@/api/master/categories';
import type { Component, ComponentCreate, ComponentUpdate } from '@/api/master/components';
import type { Customer, CustomerCreate, CustomerUpdate } from '@/api/master/customers';
import type { DefectType, DefectTypeCreate, DefectTypeUpdate } from '@/api/master/defect-types';
import type { Employee, EmployeeCreate, EmployeeUpdate } from '@/api/master/employees';
import type { IpqcCode, IpqcCodeCreate, IpqcCodeUpdate, IpqcMachine } from '@/api/master/ipqc-codes';
import type { IqcComponent, IqcComponentCreate, IqcComponentUpdate } from '@/api/master/iqc-components';
import type { Line, LineCreate, LineUpdate } from '@/api/master/lines';
import type { OqcProduct, OqcProductCreate, OqcProductUpdate } from '@/api/master/oqc-products';
import type { Supplier, SupplierCreate, SupplierUpdate } from '@/api/master/suppliers';
import { fail, ok, paged, route, type MockRequest, type MockResult } from '../core';
import { skusOf } from '../data/ipqcDetail';
import { CUSTOMERS, IQC_COMPONENTS, OQC_PRODUCTS, SUPPLIERS, customerByCode } from '../data/master';

const CREATED = '2026-01-05T08:00:00Z';

// Chỉ import KIỂU từ `@/api/*`: các module đó import `apiClient` (client.ts → adapter → handlers),
// import giá trị sẽ tạo vòng phụ thuộc và lỗi "before initialization" tuỳ thứ tự tải trang.
// Danh sách máy chép theo `IPQC_MACHINES` của `@/api/master/ipqc-codes`.
const IPQC_MACHINES: readonly IpqcMachine[] = ['JAM', 'COIL', 'ASSY', 'TAPE', 'PIN', 'WELD'];
const now = () => new Date().toISOString();

type Status = 'ACTIVE' | 'INACTIVE';
type Row = { id: number; status: Status; createdAt: string; updatedAt: string | null; version: number };

/** Chuỗi rỗng / undefined → null (form gửi '' cho ô để trống). */
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const base = (id: number): Row => ({ id, status: 'ACTIVE', createdAt: CREATED, updatedAt: null, version: 0 });

// ─── Bộ khung CRUD dùng chung ────────────────────────────────────────────────

type CrudConfig<T extends Row, C, U> = {
  path: string;
  rows: T[];
  /** Trường dùng cho tìm kiếm `q`. */
  text: (r: T) => (string | null)[];
  /** Bộ lọc riêng của từng danh mục (ngoài q / status). */
  filter?: (r: T, query: URLSearchParams) => boolean;
  /** Khoá duy nhất (thường là mã) — trùng → 409. */
  key: (r: T) => string;
  /** Kiểm tra dữ liệu, trả câu báo lỗi nếu thiếu. */
  validate?: (body: Partial<C & U>) => string | null;
  create: (body: C, id: number) => T;
  update: (row: T, body: U) => T;
  sort?: (a: T, b: T) => number;
  label: string;
};

function crud<T extends Row, C, U extends { version: number; status: Status }>(cfg: CrudConfig<T, C, U>) {
  const { path, rows } = cfg;
  let seq = rows.reduce((m, r) => Math.max(m, r.id), 0);
  const find = (id: string) => rows.find((r) => r.id === Number(id));
  const dupOf = (candidate: T, selfId?: number) =>
    rows.find((r) => r.id !== selfId && cfg.key(r).toLowerCase() === cfg.key(candidate).toLowerCase());

  route('GET', path, ({ query }) => {
    const q = (query.get('q') ?? '').trim().toLowerCase();
    const status = query.get('status');
    const list = rows.filter(
      (r) =>
        (!q || cfg.text(r).some((s) => s?.toLowerCase().includes(q))) &&
        (!status || r.status === status) &&
        (!cfg.filter || cfg.filter(r, query)),
    );
    return paged(cfg.sort ? list.slice().sort(cfg.sort) : list, query);
  });

  route('GET', `${path}/:id`, ({ params }) => find(params.id) ?? notFound(cfg.label));

  route('POST', path, ({ body }: MockRequest): MockResult => {
    const b = (body ?? {}) as C;
    const invalid = cfg.validate?.(b as unknown as Partial<C & U>);
    if (invalid) return fail(422, 'VALIDATION_ERROR', invalid);
    const row = cfg.create(b, seq + 1);
    if (dupOf(row)) return fail(409, 'DUPLICATE_CODE', `${cfg.label} "${cfg.key(row)}" đã tồn tại.`);
    seq += 1;
    rows.push(row);
    return ok(row);
  });

  const put = ({ params, body }: MockRequest): MockResult => {
    const row = find(params.id);
    if (!row) return notFound(cfg.label);
    const b = (body ?? {}) as U;
    if (typeof b.version === 'number' && b.version !== row.version) {
      return fail(409, 'OPTIMISTIC_LOCK', 'Dữ liệu đã bị người khác sửa. Vui lòng tải lại rồi thử lại.');
    }
    const invalid = cfg.validate?.(b as unknown as Partial<C & U>);
    if (invalid) return fail(422, 'VALIDATION_ERROR', invalid);
    const next: T = {
      ...cfg.update(row, b),
      id: row.id,
      status: b.status ?? row.status,
      createdAt: row.createdAt,
      updatedAt: now(),
      version: row.version + 1,
    };
    if (dupOf(next, row.id)) return fail(409, 'DUPLICATE_CODE', `${cfg.label} "${cfg.key(next)}" đã tồn tại.`);
    rows[rows.indexOf(row)] = next;
    return ok(next);
  };
  route('PUT', `${path}/:id`, put);
  route('PATCH', `${path}/:id`, put);

  route('DELETE', `${path}/:id`, ({ params }): MockResult => {
    const row = find(params.id);
    if (!row) return notFound(cfg.label);
    rows.splice(rows.indexOf(row), 1);
    return ok(null);
  });
}

const notFound = (label: string) => fail(404, 'NOT_FOUND', `Không tìm thấy ${label.toLowerCase()}.`);
const required = (v: unknown, name: string) => (str(v) ? null : `${name} không được để trống.`);
const firstError = (...errs: (string | null)[]) => errs.find((e) => e) ?? null;
const byCode = <T extends { code: string }>(a: T, b: T) => a.code.localeCompare(b.code);

// ─── NCC ─────────────────────────────────────────────────────────────────────

/** Liên hệ MẪU — email / số điện thoại cố ý dùng tên miền và đầu số demo, không phải thông tin thật. */
const SUPPLIER_CONTACT: Record<string, [string, string, string, string]> = {
  TPH: ['Nguyễn Văn Hùng', 'tph@sinfonia-demo.local', '0900 000 001', 'KCN Quang Minh, Mê Linh, Hà Nội'],
  HLG: ['Trần Thị Lan', 'hlg@sinfonia-demo.local', '0900 000 002', 'KCN Thăng Long, Đông Anh, Hà Nội'],
  SWV: ['Sato Kenji', 'swv@sinfonia-demo.local', '0900 000 003', 'KCN Nội Bài, Sóc Sơn, Hà Nội'],
  MKH: ['Lê Minh Khang', 'mkh@sinfonia-demo.local', '0900 000 004', 'KCN Yên Phong, Bắc Ninh'],
  NTP: ['Phạm Quốc Tiến', 'ntp@sinfonia-demo.local', '0900 000 005', 'KCN Bá Thiện, Bình Xuyên, Vĩnh Phúc'],
};

const suppliers: Supplier[] = SUPPLIERS.map((s) => {
  const c = SUPPLIER_CONTACT[s.code];
  return {
    ...base(s.id),
    code: s.code,
    nameVi: s.name,
    nameJa: null,
    contactName: c?.[0] ?? null,
    contactEmail: c?.[1] ?? null,
    contactPhone: c?.[2] ?? null,
    address: c?.[3] ?? null,
  };
});

crud<Supplier, SupplierCreate, SupplierUpdate>({
  path: '/master/suppliers',
  label: 'Nhà cung cấp',
  rows: suppliers,
  text: (r) => [r.code, r.nameVi, r.nameJa],
  key: (r) => r.code,
  validate: (b) => firstError(b.code === undefined ? null : required(b.code, 'Mã NCC'), required(b.nameVi, 'Tên NCC')),
  create: (b, id) => ({
    ...base(id),
    code: str(b.code) ?? '',
    nameVi: str(b.nameVi) ?? '',
    nameJa: str(b.nameJa),
    contactName: str(b.contactName),
    contactEmail: str(b.contactEmail),
    contactPhone: str(b.contactPhone),
    address: str(b.address),
  }),
  update: (r, b) => ({
    ...r,
    nameVi: str(b.nameVi) ?? r.nameVi,
    nameJa: str(b.nameJa),
    contactName: str(b.contactName),
    contactEmail: str(b.contactEmail),
    contactPhone: str(b.contactPhone),
    address: str(b.address),
  }),
});

// ─── Khách hàng ──────────────────────────────────────────────────────────────

const CUSTOMER_JA: Record<string, string> = { CANON: 'キヤノン', KYOCERA: '京セラ', BROTHER: 'ブラザー', PFU: 'ピーエフユー' };

const customers: Customer[] = CUSTOMERS.map((c) => ({
  ...base(c.id),
  code: c.code,
  nameVi: c.name,
  nameJa: CUSTOMER_JA[c.code] ?? null,
  country: 'JP',
}));

crud<Customer, CustomerCreate, CustomerUpdate>({
  path: '/master/customers',
  label: 'Khách hàng',
  rows: customers,
  text: (r) => [r.code, r.nameVi, r.nameJa],
  key: (r) => r.code,
  validate: (b) => firstError(b.code === undefined ? null : required(b.code, 'Mã khách hàng'), required(b.nameVi, 'Tên khách hàng')),
  create: (b, id) => ({ ...base(id), code: str(b.code) ?? '', nameVi: str(b.nameVi) ?? '', nameJa: str(b.nameJa), country: str(b.country) }),
  update: (r, b) => ({ ...r, nameVi: str(b.nameVi) ?? r.nameVi, nameJa: str(b.nameJa), country: str(b.country) }),
});

// ─── Nhóm hàng ───────────────────────────────────────────────────────────────

const CATEGORY_SEED: [string, string, string][] = [
  ['PLA', 'Linh kiện nhựa', '樹脂部品'],
  ['MET', 'Linh kiện kim loại', '金属部品'],
  ['COI', 'Cuộn dây', 'コイル'],
  ['SPR', 'Lò xo', 'スプリング'],
  ['CLT', 'Clutch thành phẩm', 'クラッチ完成品'],
  ['SUB', 'Vật tư phụ', '副資材'],
];

const categories: Category[] = CATEGORY_SEED.map(([code, nameVi, nameJa], i) => ({ ...base(i + 1), code, nameVi, nameJa }));
const categoryId = (code: string) => categories.find((c) => c.code === code)?.id ?? null;

crud<Category, CategoryCreate, CategoryUpdate>({
  path: '/master/categories',
  label: 'Nhóm hàng',
  rows: categories,
  text: (r) => [r.code, r.nameVi, r.nameJa],
  key: (r) => r.code,
  validate: (b) => firstError(b.code === undefined ? null : required(b.code, 'Mã nhóm'), required(b.nameVi, 'Tên nhóm')),
  create: (b, id) => ({ ...base(id), code: str(b.code) ?? '', nameVi: str(b.nameVi) ?? '', nameJa: str(b.nameJa) }),
  update: (r, b) => ({ ...r, nameVi: str(b.nameVi) ?? r.nameVi, nameJa: str(b.nameJa) }),
});

// ─── Line sản xuất ───────────────────────────────────────────────────────────

const LINE_SEED: [string, string, string, Status][] = [
  ['L1', 'Line 1 — Lắp ráp clutch 50TC / 60TD', 'ライン1 組立', 'ACTIVE'],
  ['L2', 'Line 2 — Lắp ráp clutch 35TC / 28TA', 'ライン2 組立', 'ACTIVE'],
  ['L3', 'Line 3 — Lắp ráp clutch 42TB', 'ライン3 組立', 'ACTIVE'],
  ['L4', 'Line 4 — Quấn dây & hàn', 'ライン4 巻線・溶接', 'ACTIVE'],
  ['L5', 'Line 5 — Line dự phòng', 'ライン5 予備', 'INACTIVE'],
];

const lines: Line[] = LINE_SEED.map(([code, nameVi, nameJa, status], i) => ({ ...base(i + 1), code, nameVi, nameJa, status }));

crud<Line, LineCreate, LineUpdate>({
  path: '/master/lines',
  label: 'Line',
  rows: lines,
  text: (r) => [r.code, r.nameVi, r.nameJa],
  key: (r) => r.code,
  validate: (b) => firstError(b.code === undefined ? null : required(b.code, 'Mã line'), required(b.nameVi, 'Tên line')),
  create: (b, id) => ({ ...base(id), code: str(b.code) ?? '', nameVi: str(b.nameVi) ?? '', nameJa: str(b.nameJa) }),
  update: (r, b) => ({ ...r, nameVi: str(b.nameVi) ?? r.nameVi, nameJa: str(b.nameJa) }),
});

// ─── Loại lỗi ────────────────────────────────────────────────────────────────

const DEFECT_SEED: [string, string, string, DefectType['causeGroup']][] = [
  ['DF-BAV', 'Bavia', 'バリ', 'SUPPLIER'],
  ['DF-SCR', 'Trầy xước', 'キズ', 'PRODUCTION'],
  ['DF-DIM', 'Sai kích thước', '寸法不良', 'SUPPLIER'],
  ['DF-CAV', 'Thiếu Cav', 'キャビ欠品', 'SUPPLIER'],
  ['DF-OIL', 'Bẩn dầu', '油汚れ', 'PRODUCTION'],
  ['DF-DEF', 'Biến dạng', '変形', 'PRODUCTION'],
  ['DF-SHT', 'Thiếu nhựa (short shot)', 'ショート', 'SUPPLIER'],
  ['DF-WND', 'Quấn dây lỗi', '巻線不良', 'PRODUCTION'],
  ['DF-WLD', 'Hàn không ngấu', '溶接不良', 'PRODUCTION'],
  ['DF-TRQ', 'Mô-men ngoài chuẩn', 'トルク不良', 'DESIGN'],
  ['DF-INT', 'Kẹt / lắp chặt', '干渉', 'DESIGN'],
  ['DF-LBL', 'Sai nhãn / khắc dấu', '刻印不良', 'PRODUCTION'],
];

const defectTypes: DefectType[] = DEFECT_SEED.map(([code, nameVi, nameJa, causeGroup], i) => ({
  ...base(i + 1),
  code,
  nameVi,
  nameJa,
  causeGroup,
}));

crud<DefectType, DefectTypeCreate, DefectTypeUpdate>({
  path: '/master/defect-types',
  label: 'Loại lỗi',
  rows: defectTypes,
  text: (r) => [r.code, r.nameVi, r.nameJa],
  filter: (r, query) => !query.get('causeGroup') || r.causeGroup === query.get('causeGroup'),
  key: (r) => r.code,
  validate: (b) =>
    firstError(
      b.code === undefined ? null : required(b.code, 'Mã lỗi'),
      required(b.nameVi, 'Tên lỗi'),
      b.causeGroup ? null : 'Nhóm nguyên nhân không được để trống.',
    ),
  create: (b, id) => ({ ...base(id), code: str(b.code) ?? '', nameVi: str(b.nameVi) ?? '', nameJa: str(b.nameJa), causeGroup: b.causeGroup }),
  update: (r, b) => ({ ...r, nameVi: str(b.nameVi) ?? r.nameVi, nameJa: str(b.nameJa), causeGroup: b.causeGroup ?? r.causeGroup }),
});

// ─── Nhân viên ───────────────────────────────────────────────────────────────

const EMPLOYEE_SEED: [string, string, string, string][] = [
  ['NV0012', 'Nguyễn Văn Tài', 'Trưởng phòng QC', 'QC'],
  ['NV0027', 'Trần Thị Ngọc', 'Kỹ sư QC', 'QC'],
  ['NV0035', 'Lê Văn Phúc', 'Nhân viên kiểm tra IQC', 'QC'],
  ['NV0041', 'Phạm Thị Hằng', 'Nhân viên kiểm tra OQC', 'QC'],
  ['NV0058', 'Đặng Văn Khoa', 'Nhân viên kiểm tra IPQC', 'QC'],
  ['NV0063', 'Võ Thị Yến', 'Tổ trưởng sản xuất', 'PRO'],
  ['NV0077', 'Bùi Văn Sơn', 'Công nhân vận hành', 'PRO'],
  ['NV0084', 'Hoàng Thị Mai', 'Quản đốc', 'PRO'],
  ['NV0091', 'Đỗ Minh Quân', 'Nhân viên mua hàng', 'PUR'],
  ['NV0103', 'Ngô Thị Thu', 'Trưởng phòng mua hàng', 'PUR'],
  ['NV0116', 'Vũ Đức Anh', 'Nhân viên kế hoạch', 'PC'],
  ['NV0122', 'Phan Thị Hoa', 'Trưởng phòng kế hoạch', 'PC'],
];

const employees: Employee[] = EMPLOYEE_SEED.map(([code, fullName, position, department], i) => ({
  ...base(i + 1),
  code,
  fullName,
  position,
  department,
  userId: null,
}));

crud<Employee, EmployeeCreate, EmployeeUpdate>({
  path: '/master/employees',
  label: 'Nhân viên',
  rows: employees,
  text: (r) => [r.code, r.fullName, r.position, r.department],
  filter: (r, query) => !query.get('department') || r.department === query.get('department'),
  key: (r) => r.code,
  validate: (b) => firstError(b.code === undefined ? null : required(b.code, 'Mã nhân viên'), required(b.fullName, 'Họ tên')),
  create: (b, id) => ({
    ...base(id),
    code: str(b.code) ?? '',
    fullName: str(b.fullName) ?? '',
    position: str(b.position),
    department: str(b.department),
    userId: null,
  }),
  update: (r, b) => ({ ...r, fullName: str(b.fullName) ?? r.fullName, position: str(b.position), department: str(b.department) }),
});

// ─── Linh kiện (master chung) ────────────────────────────────────────────────

/** Nhóm hàng theo tiền tố mã linh kiện IQC. */
const PART_CATEGORY: Record<string, string> = {
  PIN: 'MET', BOB: 'PLA', HSG: 'PLA', SPR: 'SPR', CAP: 'PLA', SFT: 'MET', RTC: 'MET', BSH: 'MET',
  WSH: 'MET', GER: 'PLA', STR: 'MET', BRK: 'MET', CVR: 'PLA', CLR: 'MET', HUB: 'PLA', PLT: 'MET',
};

const supplierCode = (id: number | null) => (id == null ? null : (suppliers.find((s) => s.id === id)?.code ?? null));
const categoryCode = (id: number | null) => (id == null ? null : (categories.find((c) => c.id === id)?.code ?? null));
const customerCode = (id: number | null) => (id == null ? null : (customers.find((c) => c.id === id)?.code ?? null));

const components: Component[] = [
  ...IQC_COMPONENTS.map((c): Component => {
    const catId = categoryId(PART_CATEGORY[c.code.slice(0, 3)] ?? 'SUB');
    return {
      ...base(c.id),
      code: c.code,
      nameVi: c.name,
      nameJa: null,
      drawingNo: `DWG-${c.code}`,
      supplierId: c.supplierId,
      supplierCode: supplierCode(c.supplierId),
      categoryId: catId,
      categoryCode: categoryCode(catId),
      customerId: null,
      customerCode: null,
    };
  }),
  ...OQC_PRODUCTS.map((p, i): Component => {
    const cust = customerByCode(p.customerCode);
    const catId = categoryId('CLT');
    return {
      ...base(IQC_COMPONENTS.length + i + 1),
      code: p.code,
      nameVi: p.name,
      nameJa: null,
      drawingNo: p.customerPartNo,
      supplierId: null,
      supplierCode: null,
      categoryId: catId,
      categoryCode: categoryCode(catId),
      customerId: cust.id,
      customerCode: cust.code,
    };
  }),
];

/** Gắn lại mã NCC / nhóm / khách hàng theo id (trường dẫn xuất). */
const withRefs = (r: Component, supplierId: number | null, catId: number | null, customerId: number | null): Component => ({
  ...r,
  supplierId,
  supplierCode: supplierCode(supplierId),
  categoryId: catId,
  categoryCode: categoryCode(catId),
  customerId,
  customerCode: customerCode(customerId),
});
const idOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

crud<Component, ComponentCreate, ComponentUpdate>({
  path: '/master/components',
  label: 'Linh kiện',
  rows: components,
  text: (r) => [r.code, r.nameVi, r.nameJa, r.drawingNo],
  filter: (r, query) =>
    (!query.get('supplierId') || r.supplierId === Number(query.get('supplierId'))) &&
    (!query.get('categoryId') || r.categoryId === Number(query.get('categoryId'))) &&
    (!query.get('customerId') || r.customerId === Number(query.get('customerId'))),
  key: (r) => r.code,
  validate: (b) => firstError(b.code === undefined ? null : required(b.code, 'Mã linh kiện'), required(b.nameVi, 'Tên linh kiện')),
  create: (b, id) =>
    withRefs(
      {
        ...base(id),
        code: str(b.code) ?? '',
        nameVi: str(b.nameVi) ?? '',
        nameJa: str(b.nameJa),
        drawingNo: str(b.drawingNo),
        supplierId: null,
        supplierCode: null,
        categoryId: null,
        categoryCode: null,
        customerId: null,
        customerCode: null,
      },
      idOrNull(b.supplierId),
      idOrNull(b.categoryId),
      idOrNull(b.customerId),
    ),
  update: (r, b) =>
    withRefs(
      { ...r, nameVi: str(b.nameVi) ?? r.nameVi, nameJa: str(b.nameJa), drawingNo: str(b.drawingNo) },
      idOrNull(b.supplierId),
      idOrNull(b.categoryId),
      idOrNull(b.customerId),
    ),
});

// ─── Linh kiện IQC (màn Cài đặt) ─────────────────────────────────────────────

const iqcComponents: IqcComponent[] = IQC_COMPONENTS.map((c) => ({
  ...base(c.id),
  code: c.code,
  name: c.name,
  supplierIds: [c.supplierId],
}));

const supplierIdsOf = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : []);

crud<IqcComponent, IqcComponentCreate, IqcComponentUpdate>({
  path: '/master/iqc-components',
  label: 'Linh kiện IQC',
  rows: iqcComponents,
  text: (r) => [r.code, r.name],
  filter: (r, query) => !query.get('supplierId') || r.supplierIds.includes(Number(query.get('supplierId'))),
  key: (r) => r.code,
  validate: (b) => required(b.code, 'Mã linh kiện'),
  create: (b, id) => ({ ...base(id), code: str(b.code) ?? '', name: str(b.name), supplierIds: supplierIdsOf(b.supplierIds) }),
  update: (r, b) => ({ ...r, code: str(b.code) ?? r.code, name: str(b.name), supplierIds: supplierIdsOf(b.supplierIds) }),
  sort: byCode,
});

// ─── Sản phẩm OQC (mã clutch) ────────────────────────────────────────────────

const oqcProducts: OqcProduct[] = OQC_PRODUCTS.map((p) => ({
  ...base(p.id),
  componentName: p.name,
  componentCode: p.code,
  customerPartCode: p.customerPartNo,
  model: p.model,
  customerId: customerByCode(p.customerCode).id,
}));

crud<OqcProduct, OqcProductCreate, OqcProductUpdate>({
  path: '/master/oqc-products',
  label: 'Sản phẩm OQC',
  rows: oqcProducts,
  text: (r) => [r.componentName, r.componentCode, r.customerPartCode, r.model],
  filter: (r, query) => !query.get('customerId') || r.customerId === Number(query.get('customerId')),
  // Duy nhất theo khách hàng + mã linh kiện + mã KH
  key: (r) => `${r.customerId}|${r.componentCode ?? ''}|${r.customerPartCode ?? ''}`,
  validate: (b) =>
    firstError(
      typeof b.customerId === 'number' ? null : 'Khách hàng không được để trống.',
      str(b.componentCode) || str(b.customerPartCode) ? null : 'Cần nhập mã linh kiện hoặc mã khách hàng.',
    ),
  create: (b, id) => ({
    ...base(id),
    componentName: str(b.componentName),
    componentCode: str(b.componentCode),
    customerPartCode: str(b.customerPartCode),
    model: str(b.model),
    customerId: b.customerId,
  }),
  update: (r, b) => ({
    ...r,
    componentName: str(b.componentName),
    componentCode: str(b.componentCode),
    customerPartCode: str(b.customerPartCode),
    model: str(b.model),
    customerId: b.customerId ?? r.customerId,
  }),
});

// ─── Mã IPQC (theo máy) ──────────────────────────────────────────────────────

const IPQC_PART_NAME: Record<IpqcMachine, string> = {
  JAM: 'Lõi jam',
  COIL: 'Cuộn dây',
  ASSY: 'Clutch assy',
  TAPE: 'Dán băng cách điện',
  PIN: 'Pin terminal',
  WELD: 'Mối hàn dây',
};
const BOBIN: Record<string, string> = { '50TC': 'BB-50A', '35TC': 'BB-35B', '42TB': 'BB-42A', '28TA': 'BB-28C' };

const ipqcCodes: IpqcCode[] = IPQC_MACHINES.flatMap((machine) =>
  skusOf(machine).map(({ sku, model }) => ({ machine, sku, model })),
).map(({ machine, sku, model }, i) => ({
  ...base(i + 1),
  code: sku,
  name: `${IPQC_PART_NAME[machine]} ${model}`,
  model,
  bobin: machine === 'COIL' || machine === 'WELD' ? (BOBIN[model] ?? null) : null,
  machine,
}));

const isMachine = (v: unknown): v is IpqcMachine => typeof v === 'string' && (IPQC_MACHINES as readonly string[]).includes(v);

crud<IpqcCode, IpqcCodeCreate, IpqcCodeUpdate>({
  path: '/master/ipqc-codes',
  label: 'Mã IPQC',
  rows: ipqcCodes,
  text: (r) => [r.code, r.name, r.model, r.bobin],
  filter: (r, query) => !query.get('machine') || r.machine === query.get('machine'),
  // PIN: 1 bản vẽ dùng chung cho 2 model → duy nhất theo máy + mã + model
  key: (r) => `${r.machine}|${r.code}|${r.model ?? ''}`,
  validate: (b) => firstError(required(b.code, 'Mã IPQC'), isMachine(b.machine) ? null : 'Máy không hợp lệ.'),
  create: (b, id) => ({ ...base(id), code: str(b.code) ?? '', name: str(b.name), model: str(b.model), bobin: str(b.bobin), machine: b.machine }),
  update: (r, b) => ({
    ...r,
    code: str(b.code) ?? r.code,
    name: str(b.name),
    model: str(b.model),
    bobin: str(b.bobin),
    machine: isMachine(b.machine) ? b.machine : r.machine,
  }),
});
