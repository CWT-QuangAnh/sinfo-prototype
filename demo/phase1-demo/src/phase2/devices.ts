// ─── Phase 2 — thiết bị đo (mục 1) ───────────────────────────────────────────
//
// Danh sách ban đầu = file thật "List dụng cụ đo SMTV" (F03-G-QC-PR-007 + danh sách OQC iPad, real.json).
// Loại thiết bị, cách kết nối, trạng thái và ngày hiệu chuẩn chưa có trong file → suy ra / giả lập (ghi rõ trên màn).
// Trường kết nối theo màn Thiết bị đo của c-QMS: RS232 · thư mục chia sẻ · U-Wave · Bluetooth · nhập tay.

import dayjs from 'dayjs';
import { create } from 'zustand';
import { hash } from '@/mock/data/seed';
import REAL from './data/real.json';

export const CONNECTIONS = ['rs232', 'sharedFile', 'uWave', 'bluetooth', 'manual'] as const;
export type Connection = (typeof CONNECTIONS)[number];

// Nhãn theo c-QMS (qms:connection, devices:connectionShort).
export const CONNECTION_LABEL: Record<Connection, [string, string]> = {
  rs232: ['RS232 / Serial', 'RS232 / シリアル'],
  sharedFile: ['Shared file', '共有ファイル'],
  uWave: ['Mitutoyo U-Wave', 'Mitutoyo U-Wave'],
  bluetooth: ['Bluetooth', 'Bluetooth'],
  manual: ['Không kết nối (nhập tay)', '未接続（手入力）'],
};
export const CONNECTION_SHORT: Record<Connection, [string, string]> = {
  rs232: ['RS232', 'RS232'],
  sharedFile: ['Shared file', '共有ファイル'],
  uWave: ['U-Wave', 'U-Wave'],
  bluetooth: ['Bluetooth', 'Bluetooth'],
  manual: ['Nhập tay', '手入力'],
};
/** Màu chip theo cách kết nối (như CONNECTION_COLOR của c-QMS). */
export const CONNECTION_COLOR: Record<Connection, string> = {
  rs232: '#818cf8',
  sharedFile: '#c084fc',
  uWave: '#38bdf8',
  bluetooth: '#22d3ee',
  manual: '#94a3b8',
};
export const chipStyle = (color: string) => ({ color, background: `${color}1f`, borderColor: `${color}59` });

export interface DeviceType {
  id: string;
  /** Mã loại (chữ in hoa, số, - _), như c-QMS. */
  code: string;
  vi: string;
  ja: string;
  unit: string;
  /** Chu kỳ hiệu chuẩn mặc định (tháng). */
  months: number;
  note: string;
  updatedAt: string;
}

const SEED_AT = dayjs().subtract(20, 'day').hour(9).minute(0).format('YYYY-MM-DDTHH:mm');
const type = (id: string, code: string, vi: string, ja: string, unit: string, months = 12): DeviceType => ({ id, code, vi, ja, unit, months, note: '', updatedAt: SEED_AT });

/** Loại thiết bị ban đầu (sửa / thêm ở tab Loại thiết bị). */
export const DEVICE_TYPES: DeviceType[] = [
  type('caliper', 'CALIPER', 'Thước cặp', 'ノギス', 'mm'),
  type('micrometer', 'MICROMETER', 'Panme (micrometer)', 'マイクロメータ', 'mm'),
  type('indicator', 'INDICATOR', 'Đồng hồ so / đo cao', 'ダイヤルゲージ / ハイトゲージ', 'mm'),
  type('vision', 'VISION', 'Máy đo hình ảnh / phóng đại', '画像測定機 / 投影機', 'mm'),
  type('cmm', 'CMM', 'Máy đo 3D / độ tròn', '三次元 / 真円度測定機', 'mm'),
  type('scale', 'SCALE', 'Cân điện tử', '電子天秤', 'g'),
  type('electric', 'ELECTRIC', 'Đồng hồ điện / máy đo điện áp', 'テスター / 耐圧試験機', 'Ω'),
  type('torque', 'TORQUE', 'Máy đo mô-men', 'トルク計', 'N·m'),
  type('gauge', 'GAUGE', 'Pin gauge / dưỡng', 'ピンゲージ / ゲージ', 'mm'),
  type('other', 'OTHER', 'Khác', 'その他', 'mm'),
];

/** Mã dụng cụ ghi trên checksheet (cột "dụng cụ" của hạng mục) ứng với loại thiết bị — VC = thước cặp (vernier caliper). */
export const TOOL_CODES_OF_TYPE: Record<string, string[]> = {
  caliper: ['VC'],
  micrometer: ['OM', 'MICROMET'],
  indicator: ['IC', 'INDICATOR'],
  vision: ['QV', 'PROJECTOR'],
  gauge: ['PG', 'PINGAUGE'],
};

/** Hạng mục có dụng cụ `tool` đo được bằng loại thiết bị `typeId` không. */
export const toolMatchesType = (tool: string, typeId: string) =>
  (TOOL_CODES_OF_TYPE[typeId] ?? []).some((code) => tool.toUpperCase().split(/[+/ ]/).includes(code) || tool.toUpperCase().startsWith(code));

export type DeviceStatus = 'online' | 'offline' | 'error';
/** Nhãn trạng thái như c-QMS (qms:deviceStatus). */
export const DEVICE_STATUS_LABEL: Record<DeviceStatus, [string, string, string]> = {
  online: ['Đã kết nối', '接続済み', 'chip-green'],
  offline: ['Chưa kết nối', '未接続', 'chip-gray'],
  error: ['Lỗi', 'エラー', 'chip-red'],
};

export interface Device {
  id: number;
  code: string;
  name: string;
  typeId: string;
  maker: string;
  model: string;
  serial: string;
  spec: string;
  resolution: string;
  unit: string;
  purchaseDate: string | null;
  purchasePrice: string;
  vendor: string;
  department: string;
  location: string;
  calibrationMonths: number;
  lastCalibratedAt: string | null;
  connection: Connection;
  /** Trường theo cách kết nối: receiverId / channel · port / baudRate / parity / dataBits / stopBits · deviceAddress · folderPath / filePattern. */
  config: Record<string, string>;
  status: DeviceStatus;
  note: string;
  /** Lấy từ file SMTV (true) hay đăng ký trên hệ thống. */
  fromFile: boolean;
  /** Thiết bị thật, kết nối được từ trình duyệt (các thiết bị khác chỉ giả lập). */
  real?: boolean;
  updatedAt: string;
}

export const nextCalibration = (d: Pick<Device, 'lastCalibratedAt' | 'calibrationMonths'>) =>
  d.lastCalibratedAt ? dayjs(d.lastCalibratedAt).add(d.calibrationMonths, 'month').format('YYYY-MM-DD') : null;

/** Sắp đến hạn = còn ≤ 30 ngày (CALIBRATION_DUE_SOON_DAYS của c-QMS). */
export const CALIBRATION_DUE_SOON_DAYS = 30;
export function calibrationState(d: Pick<Device, 'lastCalibratedAt' | 'calibrationMonths'>): 'overdue' | 'dueSoon' | null {
  const next = nextCalibration(d);
  if (!next) return null;
  const left = dayjs(next).startOf('day').diff(dayjs().startOf('day'), 'day');
  return left < 0 ? 'overdue' : left <= CALIBRATION_DUE_SOON_DAYS ? 'dueSoon' : null;
}

/** "1 năm", "6 tháng"… (formatCalibrationCycle của c-QMS). */
export const cycleLabel = (months: number): [string, string] =>
  months === 12 ? ['1 năm', '1年'] : [`${months} tháng`, `${months}ヶ月`];

/** Dòng tóm tắt kết nối: "COM3 · 9600 · 8N1", "\\QC-PC01\x\*.csv", "UWAVE-01 · CH3" (connectionSummary của c-QMS). */
export function connectionSummary(d: Pick<Device, 'connection' | 'config'>): string {
  const c = d.config;
  switch (d.connection) {
    case 'rs232':
      return `${c.port ?? '?'} · ${c.baudRate ?? '?'} · ${c.dataBits ?? 8}${(c.parity ?? 'none').charAt(0).toUpperCase()}${c.stopBits ?? 1}`;
    case 'sharedFile':
      return c.filePattern ? `${(c.folderPath ?? '').replace(/[\\/]+$/, '')}\\${c.filePattern}` : c.folderPath ?? '';
    case 'uWave':
      return `${c.receiverId ?? '?'} · CH${c.channel ?? '?'}`;
    case 'bluetooth':
      return c.deviceName ? `${c.deviceName} · ${c.deviceAddress ?? '?'}` : c.deviceAddress ?? '?';
    default:
      return '—';
  }
}

const RESOLUTION: Record<string, string> = {
  caliper: '0.01', micrometer: '0.001', indicator: '0.01', vision: '0.0001', cmm: '0.0001',
  scale: '0.001', electric: '0.01', torque: '0.01', gauge: '0.001', other: '0.01',
};

function typeOf(name: string, model: string): string {
  const n = `${name} ${model}`.toLowerCase();
  if (/thước k|caliper|cd-15/.test(n)) return 'caliper';
  if (/micrometer|panme|mdc|gma/.test(n)) return 'micrometer';
  if (/hight|height|hd-|đồng hồ so|indicator|đo cao/.test(n)) return 'indicator';
  if (/quick vision|qv-|projector|phóng đại|pj-/.test(n)) return 'vision';
  if (/roncon|độ tròn|cmm|3d/.test(n)) return 'cmm';
  if (/cân|cy-/.test(n)) return 'scale';
  if (/fluke|điện|đa năng|áp/.test(n)) return 'electric';
  if (/mômen|mô-men|torque/.test(n)) return 'torque';
  if (/pin gauge|dưỡng/.test(n)) return 'gauge';
  return 'other';
}

function connectionOf(typeId: string, transfer: string): Connection {
  if (/u-?wave/i.test(transfer)) return 'uWave';
  if (typeId === 'caliper' || typeId === 'micrometer') return 'uWave';
  if (typeId === 'vision' || typeId === 'cmm') return 'sharedFile';
  if (typeId === 'indicator' || typeId === 'scale' || typeId === 'electric' || typeId === 'torque') return 'rs232';
  return 'manual';
}

type RealDevice = { name: string; model: string; serial: string; spec: string; maker: string; code: string; dept: string; transfer: string; ipad: string };

/**
 * Thiết bị thật để demo: Mitutoyo U-WAVE Bluetooth đã ghép cặp với máy demo (Windows báo tên "0610038597",
 * MAC CC:B5:4C:D6:44:F4; service đo 7EAFD361-…). Kết nối thật qua Web Bluetooth ở màn đo.
 */
const LIVE_DEVICES: Omit<Device, 'id'>[] = [
  {
    code: 'UWAVE-BT-0610038597',
    name: 'Mitutoyo U-WAVE 0610038597',
    typeId: 'caliper',
    maker: 'Mitutoyo',
    model: 'U-WAVE (Bluetooth)',
    serial: '0610038597',
    spec: '',
    resolution: '0.01',
    unit: 'mm',
    purchaseDate: null,
    purchasePrice: '',
    vendor: '',
    department: 'QC',
    location: 'Bàn demo',
    calibrationMonths: 12,
    lastCalibratedAt: dayjs().subtract(2, 'month').date(10).format('YYYY-MM-DD'),
    connection: 'bluetooth',
    config: { deviceAddress: 'CC:B5:4C:D6:44:F4', deviceName: '0610038597', serviceUuid: '7eafd361-f150-4785-b307-47d34ed52c3c' },
    status: 'offline',
    note: '',
    fromFile: false,
    real: true,
    updatedAt: SEED_AT,
  },
];

function seed(): Device[] {
  const fromFile = seedFromFile();
  return [...LIVE_DEVICES.map((d, i) => ({ ...d, id: fromFile.length + 1 + i })), ...fromFile];
}

function seedFromFile(): Device[] {
  return (REAL.devices as RealDevice[]).map((r, i): Device => {
    const typeId = typeOf(r.name, r.model);
    const connection = connectionOf(typeId, r.transfer);
    const h = hash(`dev|${r.code}|${i}`);
    const config: Record<string, string> =
      connection === 'uWave' ? { receiverId: r.ipad ? r.ipad.replace(/\s+/g, '-') : `UWAVE-${r.dept}-0${1 + (h % 3)}`, channel: String(1 + (h % 8)) }
      : connection === 'rs232' ? { port: `COM${3 + (h % 4)}`, baudRate: '9600', parity: 'none', dataBits: '8', stopBits: '1', valueFormat: 'text', readingMode: 'perLine', parseRule: '([-+]?\\d+\\.?\\d*)', startCommand: '' }
      : connection === 'sharedFile' ? { folderPath: `\\\\QC-PC01\\${r.code || 'device'}\\export`, filePattern: '*.csv', shareDomain: '', shareUserName: 'qc-reader', sharePassword: '' }
      : {};
    return {
      id: i + 1,
      code: r.code || `SMTV-X${String(i + 1).padStart(2, '0')}`,
      name: r.name,
      typeId,
      maker: r.maker,
      model: r.model,
      serial: r.serial,
      spec: r.spec,
      resolution: RESOLUTION[typeId],
      unit: DEVICE_TYPES.find((t) => t.id === typeId)!.unit,
      purchaseDate: null,
      purchasePrice: '',
      vendor: '',
      department: r.dept,
      location: r.ipad || (r.dept === 'OQC' ? 'Bàn OQC' : `Phòng ${r.dept}`),
      calibrationMonths: 12,
      lastCalibratedAt: dayjs().subtract(1 + (h % 13), 'month').date(5 + (h % 20)).format('YYYY-MM-DD'),
      connection,
      config,
      status: connection === 'manual' ? 'offline' : h % 11 === 0 ? 'error' : h % 4 === 0 ? 'offline' : 'online',
      note: '',
      fromFile: true,
      updatedAt: dayjs(SEED_AT).add(h % 15, 'day').hour(8 + (h % 9)).minute(h % 60).format('YYYY-MM-DDTHH:mm'),
    };
  });
}

interface DeviceState {
  devices: Device[];
  types: DeviceType[];
  saveType: (t: DeviceType, isNew: boolean) => void;
  removeType: (id: string) => void;
  save: (d: Omit<Device, 'id' | 'status' | 'fromFile' | 'updatedAt'> & { id?: number }) => Device;
  remove: (id: number) => void;
  setStatus: (id: number, status: DeviceStatus) => void;
}

export const useDevices = create<DeviceState>((set, get) => ({
  devices: seed(),
  types: DEVICE_TYPES,
  saveType: (t, isNew) => {
    const next = { ...t, updatedAt: dayjs().format('YYYY-MM-DDTHH:mm') };
    set({ types: isNew ? [...get().types, next] : get().types.map((x) => (x.id === t.id ? next : x)) });
  },
  removeType: (id) => set({ types: get().types.filter((x) => x.id !== id) }),
  save: (d) => {
    const list = get().devices;
    if (d.id != null) {
      const cur = list.find((x) => x.id === d.id)!;
      const next: Device = { ...cur, ...d, id: cur.id, updatedAt: dayjs().format('YYYY-MM-DDTHH:mm') };
      set({ devices: list.map((x) => (x.id === d.id ? next : x)) });
      return next;
    }
    const created: Device = { ...d, id: Math.max(0, ...list.map((x) => x.id)) + 1, status: d.connection === 'manual' ? 'offline' : 'online', fromFile: false, updatedAt: dayjs().format('YYYY-MM-DDTHH:mm') };
    set({ devices: [created, ...list] });
    return created;
  },
  remove: (id) => set({ devices: get().devices.filter((x) => x.id !== id) }),
  setStatus: (id, status) => set({ devices: get().devices.map((x) => (x.id === id ? { ...x, status } : x)) }),
}));

export interface ConnField {
  key: string;
  vi: string;
  ja: string;
  placeholder?: string;
  required?: boolean;
  options?: { value: string; vi: string; ja: string }[];
  secret?: boolean;
}

/** Trường theo cách kết nối — cùng tên / ý nghĩa với form Thiết bị đo của c-QMS (CONNECTION_FIELDS). */
export const CONNECTION_FIELDS: Record<Connection, ConnField[]> = {
  rs232: [
    { key: 'port', vi: 'Cổng COM', ja: 'COM ポート', placeholder: 'COM3', required: true },
    { key: 'baudRate', vi: 'Baudrate', ja: 'ボーレート', placeholder: '9600', required: true },
    { key: 'parity', vi: 'Parity', ja: 'パリティ', required: true, options: [{ value: 'none', vi: 'None', ja: 'None' }, { value: 'even', vi: 'Even', ja: 'Even' }, { value: 'odd', vi: 'Odd', ja: 'Odd' }] },
    { key: 'dataBits', vi: 'Data bits', ja: 'データビット', placeholder: '8', required: true },
    { key: 'stopBits', vi: 'Stop bits', ja: 'ストップビット', placeholder: '1', required: true },
    { key: 'valueFormat', vi: 'Dạng dữ liệu nhận', ja: '受信データ形式', required: true, options: [{ value: 'text', vi: 'Chuỗi số, tách bằng quy tắc', ja: '数値文字列 (ルールで抽出)' }, { value: 'asciiHexFrame', vi: 'Khung ASCII 5 ký tự (số đếm × độ phân giải)', ja: 'ASCII 5 文字フレーム (カウント × 分解能)' }] },
    { key: 'readingMode', vi: 'Cách nhận số đo', ja: '測定値の受信方法', required: true, options: [{ value: 'perLine', vi: 'Mỗi dòng một lần đo (thiết bị bấm nút mới gửi)', ja: '1 行 1 測定 (ボタンで送信)' }, { value: 'peakBetweenZeros', vi: 'Bắt đỉnh giữa hai lần về 0 (thiết bị gửi liên tục)', ja: '0 と 0 の間のピーク (連続送信)' }] },
    { key: 'parseRule', vi: 'Quy tắc tách giá trị (regex)', ja: '値抽出ルール (正規表現)', placeholder: '([-+]?\\d+\\.?\\d*)' },
    { key: 'startCommand', vi: 'Lệnh gửi để thiết bị bắt đầu phát', ja: '送信開始コマンド', placeholder: '(không bắt buộc)' },
  ],
  sharedFile: [
    { key: 'folderPath', vi: 'Thư mục chia sẻ', ja: '共有フォルダ', placeholder: '\\\\QC-PC01\\roughness\\export hoặc /mnt/roughness', required: true },
    { key: 'filePattern', vi: 'Mẫu tên file', ja: 'ファイル名パターン', placeholder: '*.csv', required: true },
    { key: 'shareDomain', vi: 'Domain (nếu có)', ja: 'ドメイン (任意)' },
    { key: 'shareUserName', vi: 'Tài khoản đọc thư mục', ja: 'フォルダ読取アカウント' },
    { key: 'sharePassword', vi: 'Mật khẩu', ja: 'パスワード', placeholder: 'Để trống nếu giữ mật khẩu cũ', secret: true },
  ],
  uWave: [
    { key: 'receiverId', vi: 'Mã receiver U-Wave', ja: 'U-Wave レシーバー ID', placeholder: 'UWAVE-OQC-01', required: true },
    { key: 'channel', vi: 'Kênh', ja: 'チャンネル', placeholder: '1–100', required: true },
  ],
  bluetooth: [
    { key: 'deviceAddress', vi: 'Địa chỉ Bluetooth (MAC)', ja: 'Bluetooth アドレス (MAC)', placeholder: 'AA:BB:CC:DD:EE:FF', required: true },
    { key: 'deviceName', vi: 'Tên thiết bị Bluetooth', ja: 'Bluetooth 機器名' },
    { key: 'serviceUuid', vi: 'Service UUID', ja: 'Service UUID' },
  ],
  manual: [],
};

/** Hướng dẫn ngắn theo cách kết nối (như form c-QMS). */
export const CONNECTION_HINT: Partial<Record<Connection, [string, string]>> = {
  sharedFile: ['Edge agent theo dõi thư mục, đọc file kết quả mới nhất (CSV/TXT/Excel) do máy đo sinh ra và lấy giá trị đo.', 'エッジエージェントがフォルダを監視し、測定機が出力した最新の結果ファイル (CSV/TXT/Excel) から値を取得。'],
  uWave: ['Thước cặp / panme Mitutoyo gắn transmitter U-Wave, ghép cặp với receiver cắm ở máy client. Mỗi thiết bị một kênh riêng.', 'U-Wave 送信機付きのノギス / マイクロメータをクライアント PC の受信機とペアリング。機器ごとに専用チャンネル。'],
  rs232: ['Thiết bị nối cáp RS232 / USB vào máy client; bấm nút gửi trên thiết bị là số vào ô đang chọn.', 'RS232 / USB ケーブルでクライアント PC に接続。機器の送信ボタンで選択セルへ入力。'],
  bluetooth: ['Thiết bị Bluetooth ghép cặp với máy client / iPad đo.', 'Bluetooth 機器をクライアント PC / 測定用 iPad とペアリング。'],
  manual: ['Thiết bị không kết nối — operator đọc số trên thiết bị và nhập tay; giá trị được đánh dấu "Nhập tay" trong lịch sử đo.', '接続なし — 測定者が表示値を手入力。測定履歴に「手入力」と表示。'],
};
