// ─── Đọc số đo thật từ thiết bị (Web Bluetooth / Web Serial) ─────────────────
//
// Port từ c-QMS prod `pages/Inspections/measureDeviceReader.ts` (bỏ nhánh thư mục chia sẻ vì cần backend).
// Bluetooth: ghép cặp từ một thao tác bấm, kết nối GATT, bám vào characteristic tự đẩy dữ liệu của service đo
// (service khai trong thiết bị đứng đầu; service chuẩn như mức pin xét sau cùng).
// RS232 / receiver U-WAVE-R: Web Serial. Chỉ chạy trên Chrome / Edge, trang mở bằng localhost hoặc https.

import type { Device } from './devices';

export type ReadFailure = 'unsupported' | 'noChooser' | 'cancelled' | 'openFailed' | 'readFailed' | 'connectFailed' | 'noChannel' | 'disconnected';

/** Trình duyệt trong app Claude (Electron) không có hộp thoại chọn thiết bị: requestDevice tự huỷ ngay. */
const IN_CLAUDE_APP = / Claude\//.test(navigator.userAgent);

export const FAILURE_LABEL: Record<ReadFailure, [string, string]> = {
  noChooser: ['Trình duyệt trong app Claude không chọn được thiết bị Bluetooth — mở trang bằng Chrome / Edge', 'Claude アプリ内ブラウザは Bluetooth 機器を選択できません — Chrome / Edge で開いてください'],
  unsupported: ['Trình duyệt không hỗ trợ (dùng Chrome / Edge, mở bằng localhost hoặc https)', '非対応ブラウザ (Chrome / Edge、localhost か https で開く)'],
  cancelled: ['Không chọn thiết bị (huỷ, hoặc thiết bị không hiện trong danh sách của trình duyệt)', '機器が選択されませんでした (キャンセル、または一覧に表示されない)'],
  openFailed: ['Không mở được cổng', 'ポートを開けません'],
  readFailed: ['Mất dữ liệu từ cổng', 'ポートの読取に失敗'],
  connectFailed: ['Không kết nối được thiết bị (thiết bị đang bận với app khác?)', '機器に接続できません (他アプリで使用中?)'],
  noChannel: ['Thiết bị không có kênh gửi số đo (kiểm tra Service UUID)', '測定値の送信チャネルがありません (Service UUID を確認)'],
  disconnected: ['Thiết bị đã ngắt kết nối', '機器が切断されました'],
};

export interface ReadSession {
  deviceName: string;
  stop: () => Promise<void>;
}

export interface ReadHandlers {
  onValue: (value: number) => void;
  /** Gói thô vừa nhận (hex + ASCII) — hiện trên màn để dò định dạng thiết bị lạ. */
  onRaw?: (raw: string) => void;
  /** Phiên dừng vì lỗi / thiết bị ngắt; `detail` là nguyên văn lỗi trình duyệt. */
  onFailure: (failure: ReadFailure, detail?: string) => void;
}

/** Thiết bị đọc được bằng trình duyệt (prototype không có backend nên bỏ thư mục chia sẻ). */
export const isLiveReadable = (d: Pick<Device, 'connection'>) => d.connection === 'bluetooth' || d.connection === 'uWave' || d.connection === 'rs232';

export async function startReadSession(device: Device, handlers: ReadHandlers): Promise<ReadSession | null> {
  if (device.connection === 'bluetooth') return startBluetooth(device, handlers);
  if (device.connection === 'rs232' || device.connection === 'uWave') return startSerial(device, handlers);
  handlers.onFailure('unsupported');
  return null;
}

// ─── Bluetooth ───────────────────────────────────────────────────────────────

/** Service mọi thiết bị BLE đều có (tên, thông tin máy, mức pin) — không mang số đo. */
const BLE_STANDARD_SERVICES = [
  '00001800-0000-1000-8000-00805f9b34fb',
  '00001801-0000-1000-8000-00805f9b34fb',
  '0000180a-0000-1000-8000-00805f9b34fb',
  '0000180f-0000-1000-8000-00805f9b34fb',
];

/** Khung nhị phân của thiết bị đo Bluetooth: `10 <đếm> <số lẻ> <int32 LE>` (như prod). */
const BLE_FRAME_HEADER = 0x10;
const BLE_FRAME_LENGTH = 7;
const BLE_FRAME_MAX_DECIMALS = 4;

interface GattCharacteristic extends EventTarget {
  uuid: string;
  properties: { notify: boolean; indicate: boolean };
  value?: DataView;
  startNotifications: () => Promise<unknown>;
  stopNotifications: () => Promise<unknown>;
}
interface GattService {
  uuid: string;
  getCharacteristics: () => Promise<GattCharacteristic[]>;
}
interface GattServer {
  getPrimaryServices: () => Promise<GattService[]>;
}

const norm = (uuid?: string) => (uuid ?? '').trim().toLowerCase();

/** Thiết bị trang đã được cấp quyền lần trước (chỉ khi trình duyệt có getDevices) — khỏi chọn lại. */
async function permittedDevice(name: string): Promise<BluetoothDevice | null> {
  if (!navigator.bluetooth?.getDevices) return null;
  try {
    const list = await navigator.bluetooth.getDevices();
    const want = name.trim().toLowerCase();
    return list.find((d) => want && (d.name ?? '').toLowerCase() === want) ?? (list.length === 1 ? list[0] : null);
  } catch {
    return null;
  }
}

async function startBluetooth(device: Device, handlers: ReadHandlers): Promise<ReadSession | null> {
  if (!navigator.bluetooth) {
    handlers.onFailure('unsupported');
    return null;
  }
  const btName = device.config.deviceName?.trim() ?? '';
  const serviceUuid = norm(device.config.serviceUuid);
  const optionalServices = serviceUuid ? [...BLE_STANDARD_SERVICES, serviceUuid] : [...BLE_STANDARD_SERVICES];

  let bt = await permittedDevice(btName);
  if (!bt) {
    try {
      // Có tên thì hộp thoại chỉ hiện đúng thiết bị đó — người demo không phải dò trong danh sách.
      bt = await navigator.bluetooth.requestDevice(btName ? { filters: [{ name: btName }], optionalServices } : { acceptAllDevices: true, optionalServices });
    } catch (error) {
      handlers.onFailure(isCancelled(error) ? (IN_CLAUDE_APP ? 'noChooser' : 'cancelled') : 'unsupported', IN_CLAUDE_APP ? undefined : detailOf(error));
      return null;
    }
  }
  const gatt = bt.gatt;
  if (!gatt) {
    handlers.onFailure('connectFailed');
    return null;
  }

  const decoder = new TextDecoder();
  const parseRule = device.config.parseRule?.trim() || ANY_NUMBER;
  const subscribed: { ch: GattCharacteristic; fn: (e: Event) => void }[] = [];
  let stopped = false;

  const onDisconnect = () => {
    if (!stopped) handlers.onFailure('disconnected');
  };

  try {
    const server = (await gatt.connect()) as unknown as GattServer;
    const services = await server.getPrimaryServices();
    const channels = await pushingCharacteristics(services, serviceUuid);
    if (channels.length === 0) {
      gatt.disconnect();
      handlers.onFailure('noChannel');
      return null;
    }
    for (const ch of channels) {
      const fn = (e: Event) => {
        const data = (e.target as unknown as GattCharacteristic).value;
        if (!data) return;
        handlers.onRaw?.(rawOf(data));
        const frame = decodeBinaryFrame(data);
        if (frame !== null) {
          handlers.onValue(frame);
          return;
        }
        const parsed = parseNumber(parseRule, decoder.decode(data));
        if (parsed !== null) handlers.onValue(parsed);
      };
      ch.addEventListener('characteristicvaluechanged', fn);
      await ch.startNotifications();
      subscribed.push({ ch, fn });
    }
    bt.addEventListener('gattserverdisconnected', onDisconnect);
  } catch (error) {
    gatt.disconnect();
    handlers.onFailure('connectFailed', detailOf(error));
    return null;
  }

  const btRef = bt;
  return {
    deviceName: bt.name ?? device.name,
    stop: async () => {
      stopped = true;
      btRef.removeEventListener('gattserverdisconnected', onDisconnect);
      for (const { ch, fn } of subscribed) {
        ch.removeEventListener('characteristicvaluechanged', fn);
        await ch.stopNotifications().catch(() => undefined);
      }
      gatt.disconnect();
    },
  };
}

/**
 * Characteristic tự đẩy dữ liệu (notify / indicate) của service đo. Service khai trong thiết bị đứng đầu; không
 * khai thì service ngoài chuẩn trước, vì mức pin cũng notify nên bám nhầm thì ô đo không bao giờ nhận số.
 */
async function pushingCharacteristics(services: GattService[], wanted: string): Promise<GattCharacteristic[]> {
  const rank = (s: GattService) => (wanted && norm(s.uuid) === wanted ? 0 : BLE_STANDARD_SERVICES.includes(norm(s.uuid)) ? 2 : 1);
  for (const service of [...services].sort((a, b) => rank(a) - rank(b))) {
    const list = await service.getCharacteristics().catch((): GattCharacteristic[] => []);
    const pushing = list.filter((c) => c.properties.notify || c.properties.indicate);
    if (pushing.length > 0) return pushing;
  }
  return [];
}

function decodeBinaryFrame(frame: DataView): number | null {
  if (frame.byteLength !== BLE_FRAME_LENGTH || frame.getUint8(0) !== BLE_FRAME_HEADER) return null;
  const decimals = frame.getUint8(2);
  if (decimals > BLE_FRAME_MAX_DECIMALS) return null;
  return Number((frame.getInt32(3, true) / 10 ** decimals).toFixed(decimals));
}

function rawOf(data: DataView): string {
  const bytes = Array.from(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ');
  const ascii = bytes.map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('');
  return `${hex}  |${ascii}|`;
}

// ─── Serial (RS232 / receiver U-WAVE-R) ─────────────────────────────────────

/** Cổng COM ảo mặc định của receiver U-WAVE-R. */
const UWAVE_SERIAL: SerialPortOpenOptions = { baudRate: 57600, dataBits: 8, stopBits: 1, parity: 'none' };
/** Số đo U-Wave là số có dấu sau mã kênh trong dòng dữ liệu. */
const UWAVE_VALUE = '[+-]\\d+(?:\\.\\d+)?';
const ANY_NUMBER = '[+-]?\\d+(?:\\.\\d+)?';

async function startSerial(device: Device, handlers: ReadHandlers): Promise<ReadSession | null> {
  if (!navigator.serial) {
    handlers.onFailure('unsupported');
    return null;
  }
  let port: SerialPort;
  try {
    port = await navigator.serial.requestPort();
  } catch (error) {
    handlers.onFailure(isCancelled(error) ? 'cancelled' : 'unsupported', detailOf(error));
    return null;
  }
  const c = device.config;
  const options: SerialPortOpenOptions =
    device.connection === 'uWave'
      ? UWAVE_SERIAL
      : { baudRate: Number(c.baudRate) || 9600, dataBits: c.dataBits === '7' ? 7 : 8, stopBits: c.stopBits === '2' ? 2 : 1, parity: c.parity === 'even' || c.parity === 'odd' ? c.parity : 'none' };
  try {
    await port.open(options);
  } catch (error) {
    handlers.onFailure('openFailed', detailOf(error));
    return null;
  }
  const reader = port.readable?.getReader();
  if (!reader) {
    await port.close().catch(() => undefined);
    handlers.onFailure('openFailed');
    return null;
  }
  const rule = device.connection === 'uWave' ? UWAVE_VALUE : c.parseRule?.trim() || ANY_NUMBER;
  let stopped = false;
  void (async () => {
    const decoder = new TextDecoder();
    let pending = '';
    try {
      while (!stopped) {
        const { value, done } = await reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });
        const lines = pending.split(/[\r\n]+/);
        pending = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          handlers.onRaw?.(line);
          const v = parseNumber(rule, line);
          if (v !== null) handlers.onValue(v);
        }
      }
    } catch {
      if (!stopped) handlers.onFailure('readFailed');
    }
  })();

  return {
    deviceName: device.name,
    stop: async () => {
      stopped = true;
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
      await port.close().catch(() => undefined);
    },
  };
}

// ─── Chung ───────────────────────────────────────────────────────────────────

/** Có nhóm bắt `( )` → lấy nhóm 1, không có → cả đoạn khớp (applyParseRule của prod). */
function parseNumber(rule: string, raw: string): number | null {
  let re: RegExp;
  try {
    re = new RegExp(rule);
  } catch {
    return null;
  }
  const m = re.exec(raw);
  if (!m) return null;
  const text = (m[1] ?? m[0]).trim().replace(',', '.');
  const v = Number(text);
  return text === '' || Number.isNaN(v) ? null : v;
}

const isCancelled = (error: unknown) => error instanceof DOMException && error.name === 'NotFoundError';
const detailOf = (error: unknown) => (error instanceof Error ? `${error.name}: ${error.message}` : undefined);
