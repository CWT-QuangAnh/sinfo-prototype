// Truy xuất một ô đã đo (như TracePopover của c-QMS): lô, CAV, người đo, thiết bị / nhập tay, thời gian, lý do đo
// lại và các lần đo trước bị thay. Giá trị đã ghi nhận không sửa được; muốn đổi thì "Đo lại ô này" kèm lý do —
// lần cũ vẫn giữ trong "Các lần đo trước".

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { Req } from '../../components/bits';
import { SYMBOL, judgeValue } from '../../logic';
import { displayName } from '../../store';
import { cavLabel } from '../../data/moldSeed';
import { useTr } from '../../i18n';
import type { CellReading, CellTrace, P2Item, P2Sheet } from '../../types';

const WIDTH = 360;
const fmtAt = (iso: string) => dayjs(iso).format('DD/MM/YYYY HH:mm:ss');
const shown = (v: CellReading['value']) => (v === null ? '—' : String(v));

interface Props {
  anchor: HTMLElement;
  sheet: P2Sheet;
  item: P2Item;
  sample: number;
  trace: CellTrace;
  canRemeasure: boolean;
  onRemeasure: (reason: string) => void;
  onClose: () => void;
}

export default function CellTracePopover({ anchor, sheet, item, sample, trace, canRemeasure, onRemeasure, onClose }: Props) {
  const tr = useTr();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const cur = trace.current;

  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const h = ref.current?.offsetHeight ?? 360;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - WIDTH / 2), window.innerWidth - WIDTH - 8);
    const below = r.bottom + 6;
    setPos({ left, top: below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : below });
  }, [anchor, asking]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [anchor, onClose]);

  if (!cur) return null;
  const verdict = judgeValue(item, cur.value);
  const color = verdict === 'ng' ? 'var(--danger)' : verdict === 'warn' ? 'var(--warn)' : 'var(--success)';
  const cav = sheet.cavs?.[sample];

  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div style={{ display: 'grid', gridTemplateColumns: '108px 1fr', gap: 8, minHeight: 22, alignItems: 'center' }}>
      <span className="hint">{label}</span>
      <span style={{ fontSize: 13 }}>{children}</span>
    </div>
  );

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={tr('Truy xuất giá trị đo', '測定値トレース')}
      style={{ position: 'fixed', left: pos?.left ?? -9999, top: pos?.top ?? -9999, width: WIDTH, zIndex: 80 }}
    >
      <div className="panel" style={{ padding: 0, overflow: 'hidden', boxShadow: '0 12px 32px rgba(0,0,0,0.5)' }}>
        <div style={{ padding: '12px 16px', background: verdict === 'ng' ? 'rgba(239,68,68,0.12)' : 'rgba(148,163,184,0.08)' }}>
          <div className="section-label">{tr('Truy xuất giá trị đo', '測定値トレース')}</div>
          <div className="flex items-center justify-between gap-2 mt-1">
            <span className="numeric" style={{ fontSize: 26, fontWeight: 700, color, lineHeight: 1.2 }}>
              {shown(cur.value)}
              {item.unit && typeof cur.value === 'number' && <span className="hint" style={{ fontSize: 13, marginLeft: 6 }}>{item.unit}</span>}
            </span>
            {verdict && <span className="numeric" style={{ fontSize: 20, color }}>{SYMBOL[verdict]}</span>}
          </div>
          <div className="hint">#{item.no} {item.name} · {tr('Mẫu số', 'サンプル')} {sample + 1}</div>
        </div>
        <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Row label={tr('Quy cách', '規格')}><span className="numeric">{item.spec || '—'}</span></Row>
          <Row label={tr('Lô', 'ロット')}><span className="numeric" style={{ fontWeight: 600 }}>{sheet.lotNo || '—'}</span></Row>
          {cav != null && <Row label="CAV"><span className="numeric">{cavLabel(cav)}</span></Row>}
          <Row label={tr('Người đo', '測定者')}>{displayName(cur.by)}</Row>
          <Row label={tr('Thiết bị đo', '測定機器')}>
            {cur.source === 'device' ? (
              <span>{tr('Nhận từ thiết bị đo', '測定機器から受信')}{cur.device ? <span className="hint numeric"> · {cur.device}</span> : null}</span>
            ) : (
              <span style={{ color: 'var(--warn)', fontWeight: 600 }}>{tr('Nhập tay', '手入力')}</span>
            )}
          </Row>
          <Row label={tr('Thời gian đo', '測定日時')}><span className="numeric">{fmtAt(cur.at)}</span></Row>
          {cur.reason && <Row label={tr('Lý do đo lại', '再測定理由')}>{cur.reason}</Row>}
        </div>
        {trace.replaced.length > 0 && (
          <div style={{ padding: '0 16px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div className="section-label">{tr('Các lần đo trước', '過去の測定')}</div>
            {trace.replaced.map((r, i) => (
              <div key={i} className="flex items-center gap-2" style={{ fontSize: 12 }}>
                <span className="numeric" style={{ textDecoration: 'line-through' }}>{shown(r.value)}</span>
                <span className="muted">{displayName(r.by)}</span>
                <span className="numeric muted" style={{ marginLeft: 'auto' }}>{dayjs(r.at).format('DD/MM HH:mm')}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)' }}>
          {asking ? (
            <div className="flex flex-col gap-2">
              <label className="field">
                <span>{tr('Lý do đo lại', '再測定理由')}<Req /></span>
                <textarea className="input" rows={2} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tr('VD: đặt sai vị trí đầu đo', '例: 測定位置ずれ')} />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-ghost" onClick={() => setAsking(false)}>{tr('Huỷ', 'キャンセル')}</button>
                <button type="button" className="btn btn-primary" disabled={!reason.trim()} onClick={() => onRemeasure(reason.trim())}>{tr('Đo lại', '再測定')}</button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="hint">{tr('Giá trị đã ghi nhận không sửa được', '記録済みの値は変更できません')}</span>
              {canRemeasure && <button type="button" className="btn btn-ghost" onClick={() => setAsking(true)}>{tr('Đo lại ô này', 'このセルを再測定')}</button>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
