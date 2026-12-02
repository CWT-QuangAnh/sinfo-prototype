// ─── Phase 2 — kiểu dữ liệu dùng chung ───────────────────────────────────────

export type InspType = 'IQC' | 'IPQC' | 'OQC';
export type Verdict = 'ok' | 'warn' | 'ng';

/** Một hạng mục đo / xác nhận của form. `no` = số balloon / vị trí trên bản vẽ. */
export interface P2Item {
  key: string;
  no: string;
  name: string;
  /** Quy cách nguyên văn (vd "Ф11.2 ±0.03", "364+20/0"). */
  spec: string;
  tool: string;
  kind: 'measure' | 'confirm';
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  unit: string;
  /** Vị trí balloon trên bản vẽ (% khung ảnh). */
  marker?: { x: number; y: number };
  /** Ô Excel của mẫu 1 và ô cuối khối trong file checksheet của khách (xuất ngược số đo). */
  cell?: string | null;
  blockEnd?: string | null;
}

/** Liên kết về dữ liệu Phase 1 của mã hàng (để phiếu duyệt xong hiện trong màn Phase 1). */
export type Phase1Ref =
  | { kind: 'iqc'; componentId: number }
  | { kind: 'oqc'; productId: number }
  | { kind: 'ipqc'; machine: string; sku: string; model: string }
  /** Mã thêm mới trên CWT-CQMS (từ checksheet Excel) — chưa có trong dữ liệu Dashboard. */
  | { kind: 'none' };

/** File checksheet Excel của khách gắn với mã + cách ghi số (chiều chạy, ô thông tin chung). */
export interface ProductForm {
  /** URL của file (public/p2/templates/... hoặc blob: của file vừa tải lên). */
  file: string;
  fileName: string;
  sheet: string | null;
  direction: 'vertical' | 'horizontal' | null;
  header: { source: string; valueCell: string }[];
}

export interface FormVersion {
  version: number;
  by: string;
  at: string;
  note: string;
  items: number;
}

export interface P2Product {
  id: string;
  code: string;
  name: string;
  type: InspType;
  /** NCC (IQC) · khách hàng (OQC) · máy công đoạn (IPQC). */
  partnerCode: string;
  partnerName: string;
  model?: string;
  customerPartNo?: string;
  formNo?: string | null;
  /** Mã thật của khách (spec / form / file mẫu thật). */
  real: boolean;
  items: P2Item[];
  phase1: Phase1Ref;
  /** File checksheet Excel thật của khách (public/p2/templates/...). */
  templateCode?: string;
  hasGuide?: boolean;
  drawing?: string;
  /** Số mẫu mặc định cho OQC / IPQC (IQC tính theo bảng AQL SMTV). */
  defaultSamples: number;
  /** Checksheet form: file Excel của khách + phiên bản (như c-QMS). */
  form?: ProductForm;
  formVersion?: number;
  formHistory?: FormVersion[];
  /** Thêm trên CWT-CQMS (không có trong file khách ban đầu / dữ liệu Dashboard). */
  createdHere?: boolean;
}

export type SheetStatus = 'waiting' | 'measuring' | 'leader' | 'manager' | 'approved';

export type CellValue = number | 'OK' | 'NG' | null;

/** Một lần đo của một ô (truy xuất giá trị đo, như TracePopover của c-QMS). */
export interface CellReading {
  value: CellValue;
  by: string;
  at: string;
  source: 'device' | 'manual';
  /** Tên thiết bị gửi số (thiết bị thật hoặc "F9 giả lập"). */
  device?: string;
  /** Lý do đo lại (lần đo thay cho lần trước). */
  reason?: string;
}

/** Truy xuất của một ô: lần đo hiệu lực + các lần đo trước bị thay (mới nhất trước). */
export interface CellTrace {
  /** null = ô đang chờ đo lại (đã bấm "Đo lại ô này"). */
  current: CellReading | null;
  replaced: CellReading[];
  /** Lý do đo lại, gắn vào lần đo kế tiếp của ô. */
  pendingReason?: string;
}

/** Số đo NCC đọc từ file Excel (DIMENSION DATA) hoặc nhập tay: vị trí bản vẽ → các giá trị. */
export interface NccData {
  fileName: string;
  measured: string | null;
  produced: string | null;
  points: Record<string, number[]>;
  /** CAV No. của từng giá trị (song song `points`); file không có cột CAV → không có. */
  cavs?: Record<string, (number | null)[]>;
  importedBy: string;
  importedAt: string;
}

export interface Approval {
  step: 'complete' | 'leader' | 'manager';
  action: 'submit' | 'approve' | 'return';
  by: string;
  at: string;
  note?: string;
}

export interface Countermeasure {
  cause: string;
  action: string;
  by: string;
  at: string;
  files: string[];
}

export interface Doc4M {
  id: number;
  category: 'man' | 'machine' | 'material' | 'method' | 'design';
  title: string;
  fileName?: string;
  ref?: string;
  by: string;
  at: string;
}

/** CAV của khuôn không có mẫu nào trong phiếu — người đo khai khi hoàn thành. */
export interface CavMissing {
  cavs: number[];
  /** true = CAV đang bít / ngừng (không ra sản phẩm) → không tính vào số CAV đang chạy của khuôn. */
  stopped: boolean;
  reason: string;
  by: string;
  at: string;
}

/** Phần lô cộng vào tuổi thọ khuôn khi Manager duyệt. */
export interface SheetMoldUsage {
  moldId: number;
  moldCode: string;
  activeCavs: number;
  shots: number;
  ratioBefore: number;
  ratioAfter: number;
}

export interface P2Sheet {
  id: number;
  code: string;
  productId: string;
  lotNo: string;
  qty: number;
  /** Số lần kiểm tra ghi trên phiếu = max(số mẫu ngoại quan, số mẫu kích thước) (quy tắc SMTV). */
  sampleCount: number;
  /** Số mẫu đo của hạng mục kích thước (hạng mục đo số). Không có → = sampleCount. */
  dimCount?: number;
  /** Số mẫu kiểm của hạng mục ngoại quan / xác nhận OK-NG. Không có → = sampleCount. */
  visualCount?: number;
  /** Mức kiểm theo bảng SMTV (IQC) — nhãn hiển thị. */
  aqlLevel?: string;
  status: SheetStatus;
  /** Đã bị trả về ít nhất một lần và đang đo lại. */
  returned?: boolean;
  createdBy: string;
  assignee: string;
  createdAt: string;
  completedAt?: string;
  values: Record<string, CellValue[]>;
  /** Truy xuất từng ô (ai đo, lúc nào, nguồn, các lần đo trước). Ô dựng sẵn không có → suy từ phiếu. */
  trace?: Record<string, (CellTrace | null)[]>;
  /** CAV của từng mẫu (dòng mẫu k, chung mọi hạng mục): mỗi mẫu là 1 sản phẩm của đúng 1 CAV. Chỉ mã có khuôn. */
  cavs?: (number | null)[];
  cavMissing?: CavMissing | null;
  moldUsage?: SheetMoldUsage;
  sources: Record<string, ('device' | 'manual' | null)[]>;
  ncc: NccData | null;
  note: string;
  approvals: Approval[];
  countermeasures: Record<string, Countermeasure>;
  docs4m: Doc4M[];
  /** Hạng mục của phiên bản checksheet form lúc tạo phiếu (sửa form sau đó không đổi phiếu này). */
  items?: P2Item[];
  formVersion?: number;
  /** id lô Phase 1 tạo ra khi phiếu duyệt xong. */
  phase1LotId?: number;
  demo?: boolean;
}
