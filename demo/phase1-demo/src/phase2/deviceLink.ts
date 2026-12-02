// ─── Thiết bị đang kết nối (một phiên cho cả CWT-CQMS) ──────────────────────
//
// Hai đường nhận số từ thiết bị thật:
//  1. Bàn phím (HID): thiết bị ghép cặp với Windows, bấm DATA thì số được gõ vào ô đang chọn. Trạng thái
//     "Đã kết nối / Chưa kết nối" lấy từ Windows qua dev server (`/__p2/bt-status`), hỏi lại mỗi 3 giây.
//  2. Web Bluetooth trên Chrome / Edge (`deviceReader.ts`): giữ kết nối khi chuyển màn trong CWT-CQMS, mất khi
//     tải lại trang.
// Màn đo nghe số qua `useDeviceValues`.

import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { useDevices, type Device } from './devices';
import { FAILURE_LABEL, isLiveReadable, startReadSession, type ReadFailure, type ReadSession } from './deviceReader';

export type LinkState = 'idle' | 'connecting' | 'connected';

/** Trạng thái Windows báo cho thiết bị Bluetooth đã ghép cặp; null = không hỏi được (không phải dev server Windows). */
export type OsLink = { connected: boolean; found: boolean; name?: string } | null;

interface LinkStore {
  deviceId: number | null;
  /** Tên thiết bị trình duyệt báo về (tên Bluetooth). */
  linkedName: string | null;
  /** Phiên Web Bluetooth / Serial của trình duyệt. */
  state: LinkState;
  /** Trạng thái Windows theo id thiết bị. */
  os: Record<number, OsLink>;
  lastValue: number | null;
  lastAt: string | null;
  lastRaw: string | null;
  received: number;
  error: { failure: ReadFailure; detail?: string } | null;
  connect: (device: Device) => Promise<boolean>;
  disconnect: () => Promise<void>;
  /** Số nhận qua bàn phím HID (màn đo nhận ra chuỗi gõ máy). */
  noteValue: (value: number) => void;
}

let session: ReadSession | null = null;
const listeners = new Set<(value: number, device: Device) => void>();

export const useDeviceLink = create<LinkStore>((set, get) => ({
  deviceId: null,
  linkedName: null,
  state: 'idle',
  os: {},
  lastValue: null,
  lastAt: null,
  lastRaw: null,
  received: 0,
  error: null,

  connect: async (device) => {
    await get().disconnect();
    set({ deviceId: device.id, state: 'connecting', error: null, lastRaw: null });
    const opened = await startReadSession(device, {
      onValue: (value) => {
        set((s) => ({ lastValue: value, lastAt: new Date().toISOString(), received: s.received + 1 }));
        listeners.forEach((fn) => fn(value, device));
      },
      onRaw: (raw) => set({ lastRaw: raw }),
      onFailure: (failure, detail) => {
        session = null;
        set({ state: 'idle', error: { failure, detail } });
        syncStatus(device.id);
      },
    });
    if (!opened) {
      if (get().state === 'connecting') set({ state: 'idle' });
      return false;
    }
    session = opened;
    set({ state: 'connected', linkedName: opened.deviceName });
    syncStatus(device.id);
    return true;
  },

  disconnect: async () => {
    const open = session;
    session = null;
    if (open) await open.stop();
    set({ state: 'idle', linkedName: null });
    const id = get().deviceId;
    if (id != null) syncStatus(id);
  },

  noteValue: (value) => set((s) => ({ lastValue: value, lastAt: new Date().toISOString(), received: s.received + 1 })),
}));

/** Đã kết nối = phiên trình duyệt đang mở hoặc Windows báo thiết bị đang nối. */
export function isLinked(s: Pick<LinkStore, 'deviceId' | 'state' | 'os'>, id: number) {
  return (s.deviceId === id && s.state === 'connected') || !!s.os[id]?.connected;
}

/** Cột Trạng thái của danh sách thiết bị theo trạng thái thật. */
function syncStatus(id: number) {
  const dev = useDevices.getState().devices.find((d) => d.id === id);
  if (!dev) return;
  const next = isLinked(useDeviceLink.getState(), id) ? 'online' : 'offline';
  if (dev.status !== next) useDevices.getState().setStatus(id, next);
}

/** Thiết bị chọn được để kết nối thật: thiết bị thật + thiết bị đăng ký trên hệ thống (không phải danh sách giả lập). */
export const linkableDevices = (devices: Device[]) => devices.filter((d) => isLiveReadable(d) && (d.real || !d.fromFile));

/** Thiết bị đang dùng: thiết bị của phiên trình duyệt, không thì thiết bị thật Windows báo đang nối, không thì thiết bị thật đầu tiên. */
export function useLinkStatus() {
  const link = useDeviceLink();
  const devices = useDevices((s) => s.devices);
  const real = linkableDevices(devices);
  const device =
    devices.find((d) => d.id === link.deviceId && link.state !== 'idle') ??
    real.find((d) => link.os[d.id]?.connected) ??
    devices.find((d) => d.id === link.deviceId) ??
    real[0] ??
    null;
  const linked = device ? isLinked(link, device.id) : false;
  const via: 'browser' | 'windows' | null = !device || !linked ? null : link.deviceId === device.id && link.state === 'connected' ? 'browser' : 'windows';
  return { ...link, device, linked, via, os: device ? link.os[device.id] ?? null : null };
}

const POLL_MS = 3000;

/** Hỏi Windows trạng thái các thiết bị Bluetooth thật (gắn một lần ở thanh trên). */
export function useOsLinkPolling() {
  const devices = useDevices((s) => s.devices);
  const targets = devices.filter((d) => d.real && d.connection === 'bluetooth' && d.config.deviceAddress);
  const key = targets.map((d) => `${d.id}:${d.config.deviceAddress}`).join('|');
  useEffect(() => {
    if (!key) return;
    let alive = true;
    let timer = 0;
    const tick = async () => {
      const os: Record<number, OsLink> = {};
      await Promise.all(
        targets.map(async (d) => {
          try {
            const r = await fetch(`/__p2/bt-status?addr=${encodeURIComponent(d.config.deviceAddress)}`);
            const body = r.ok ? ((await r.json()) as { found: boolean; connected: boolean; name?: string; error?: boolean }) : null;
            os[d.id] = body && !body.error ? { found: body.found, connected: body.connected, name: body.name } : null;
          } catch {
            os[d.id] = null;
          }
        }),
      );
      if (!alive) return;
      useDeviceLink.setState((s) => ({ os: { ...s.os, ...os } }));
      targets.forEach((d) => syncStatus(d.id));
      timer = window.setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` covers the targets
  }, [key]);
}

export const failureText = (e: { failure: ReadFailure; detail?: string }, tr: (vi: string, ja: string) => string) =>
  `${tr(...FAILURE_LABEL[e.failure])}${e.detail ? ` — ${e.detail}` : ''}`;

/** Nhận mỗi số thiết bị gửi về khi `enabled`; luôn gọi bản callback mới nhất. */
export function useDeviceValues(enabled: boolean, onValue: (value: number, device: Device) => void) {
  const ref = useRef(onValue);
  ref.current = onValue;
  useEffect(() => {
    if (!enabled) return;
    const fn = (value: number, device: Device) => ref.current(value, device);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, [enabled]);
}
