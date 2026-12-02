// Trạng thái thiết bị đo thật — chip trên thanh trên của mọi màn CWT-CQMS (bấm mở bảng kết nối) và thanh ở màn đo.
// "Đã kết nối" khi Windows báo thiết bị đang nối (bấm DATA là số gõ vào ô) hoặc khi trình duyệt đang giữ phiên
// Web Bluetooth.

import { useEffect, useRef, useState } from 'react';
import { connectionSummary, useDevices } from '../devices';
import { failureText, isLinked, linkableDevices, useDeviceLink, useLinkStatus, useOsLinkPolling } from '../deviceLink';
import { useTr } from '../i18n';

type Dot = 'idle' | 'connecting' | 'connected';

export function LinkDot({ state }: { state: Dot }) {
  return <span className={`dev-link-dot ${state}`} aria-hidden />;
}

/** Trạng thái + số vừa nhận + nút đọc qua Web Bluetooth của một thiết bị. */
export function DeviceLinkPanel({ compact, deviceId }: { compact?: boolean; deviceId?: number }) {
  const tr = useTr();
  const devices = useDevices((s) => s.devices);
  const link = useDeviceLink();
  const status = useLinkStatus();
  const options = linkableDevices(devices);
  const [pick, setPick] = useState<number | null>(deviceId ?? status.device?.id ?? options[0]?.id ?? null);
  const target = options.find((d) => d.id === pick) ?? devices.find((d) => d.id === pick) ?? null;
  if (!target) return <span className="hint">{tr('Chưa có thiết bị kết nối được', '接続可能な機器なし')}</span>;

  const os = link.os[target.id] ?? null;
  const browserOn = link.deviceId === target.id && link.state === 'connected';
  const connecting = link.deviceId === target.id && link.state === 'connecting';
  const linked = isLinked(link, target.id);
  const dot: Dot = linked ? 'connected' : connecting ? 'connecting' : 'idle';
  // Chỉ nói lý do khi chưa kết nối được.
  const why = linked || connecting ? null : os && !os.found ? tr('Windows chưa ghép cặp thiết bị này', 'Windows でペアリングされていません') : null;

  return (
    <div className="dev-link-panel">
      {!compact && options.length > 1 && (
        <select className="select" style={{ width: '100%' }} value={pick ?? ''} disabled={link.state !== 'idle'} onChange={(e) => setPick(Number(e.target.value))}>
          {options.map((d) => (
            <option key={d.id} value={d.id}>{d.name} · {connectionSummary(d)}</option>
          ))}
        </select>
      )}
      {!compact && options.length <= 1 && <div className="numeric" style={{ fontWeight: 600 }}>{target.name} <span className="hint">· {connectionSummary(target)}</span></div>}
      <div className="flex items-center gap-3 flex-wrap">
        <LinkDot state={dot} />
        <span className={`dev-link-state ${dot}`}>
          {linked ? tr('Đã kết nối', '接続済み') : connecting ? tr('Đang kết nối…', '接続中…') : tr('Chưa kết nối', '未接続')}
        </span>
        {link.lastValue !== null && (
          <span key={link.received} className="dev-link-value numeric flash">{link.lastValue} {target.unit}</span>
        )}
        <span className="grow" />
        {browserOn ? (
          <button type="button" className="btn btn-ghost" onClick={() => void link.disconnect()}>{tr('Ngắt kết nối', '切断')}</button>
        ) : (
          !linked && (
            <button type="button" className="btn btn-primary" disabled={connecting} onClick={() => void link.connect(target)}>
              {tr('Kết nối thiết bị', '機器を接続')}
            </button>
          )
        )}
      </div>
      {why && <div className="hint">{why}</div>}
      {link.error && link.deviceId === target.id && !browserOn && <div className="dev-link-err">{failureText(link.error, tr)}</div>}
    </div>
  );
}

/** Chip trên thanh trên: luôn thấy thiết bị đã / chưa kết nối và số vừa nhận. */
export default function DeviceLinkChip() {
  const tr = useTr();
  useOsLinkPolling();
  const status = useLinkStatus();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const dot: Dot = status.linked ? 'connected' : status.state === 'connecting' ? 'connecting' : 'idle';
  const name = status.device?.config.deviceName || status.device?.name || tr('Thiết bị', '機器');
  const label = status.linked
    ? `${name} · ${tr('Đã kết nối', '接続済み')}${status.lastValue !== null ? ` · ${status.lastValue}` : ''}`
    : dot === 'connecting'
      ? `${name} · ${tr('Đang kết nối…', '接続中…')}`
      : `${name} · ${tr('Chưa kết nối', '未接続')}`;

  return (
    <div className="dev-link" ref={ref}>
      <button type="button" className={`dev-link-chip ${dot}`} onClick={() => setOpen((o) => !o)} title={tr('Thiết bị đo thật', '実機の測定器')}>
        <LinkDot state={dot} />
        <span className="numeric">{label}</span>
      </button>
      {open && (
        <div className="dev-link-pop panel">
          <div className="section-label mb-2">{tr('Thiết bị đo kết nối', '測定機器の接続')}</div>
          <DeviceLinkPanel />
        </div>
      )}
    </div>
  );
}
