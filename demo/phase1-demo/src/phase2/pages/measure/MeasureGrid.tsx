import { useEffect, useRef, useState } from 'react';
import type { CellValue, P2Item, P2Product, P2Sheet } from '../../types';
import { SYMBOL, judgeValue, samplesFor, worstOf } from '../../logic';
import { useTr } from '../../i18n';
import { simulateValue } from '../../store';
import { useDeviceLink, useDeviceValues, useLinkStatus } from '../../deviceLink';
import { toolMatchesType } from '../../devices';
import { cavLabel } from '../../data/moldSeed';
import { toast } from '../../components/bits';
import { traceOf } from '../../store';
import CellTracePopover from './CellTracePopover';

export type CellPos = { item: number; sample: number };

/** Khoảng cách tối đa giữa hai phím của thiết bị gõ qua Bluetooth HID (người gõ tay thường > 80 ms). */
const BURST_GAP_MS = 60;

interface Props {
  product: P2Product;
  sheet: P2Sheet;
  editable: boolean;
  active: CellPos | null;
  onActive: (pos: CellPos) => void;
  selectedItem: number;
  onSelectItem: (i: number) => void;
  onSet: (item: P2Item, sample: number, v: CellValue, source: 'device' | 'manual', device?: string) => void;
  /** Mở biểu đồ kiểm soát X̄ của hạng mục (Leader / Manager / Admin, như quyền xem phân tích của c-QMS). */
  onCapability?: (item: P2Item) => void;
  /** "Đo lại ô này" kèm lý do (chỉ khi phiếu đang đo và người dùng được đo). */
  onRemeasure?: (item: P2Item, sample: number, reason: string) => void;
  onGuide?: (item: P2Item) => void;
  guideFor?: (item: P2Item) => boolean;
  /** Khuôn của phiếu (mã có khuôn): mỗi dòng mẫu chọn 1 CAV. */
  mold?: { cavs: number[]; stoppedCavs: number[] };
  onCav?: (sample: number, cav: number | null) => void;
}

/** Lưới đo: cột = hạng mục, dòng = mẫu. F9 = dụng cụ gửi số (trong spec), Shift+F9 = giá trị NG. */
export default function MeasureGrid({ product, sheet, editable, active, onActive, selectedItem, onSelectItem, onSet, onGuide, guideFor, mold, onCav, onCapability, onRemeasure }: Props) {
  const tr = useTr();
  // Cột đo bằng loại thiết bị thật (VC = thước cặp) được gắn tên thiết bị + chấm trạng thái.
  const { device: linkDevice, linked } = useLinkStatus();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ pos: CellPos; text: string } | null>(null);
  // Ô đã có giá trị không sửa được (như c-QMS): bấm vào thì mở truy xuất; muốn đổi thì "Đo lại ô này" kèm lý do.
  const [traceAt, setTraceAt] = useState<{ pos: CellPos; anchor: HTMLElement } | null>(null);
  const items = product.items;
  // Số dòng = số mẫu lớn nhất; hạng mục ít mẫu hơn (vd kích thước 13 / ngoại quan 50) có ô thừa bị khoá.
  const nOf = (i: number) => samplesFor(sheet, items[i]);
  const n = Math.max(1, ...items.map((_, i) => nOf(i)));

  const next = (pos: CellPos): CellPos | null => {
    if (pos.sample + 1 < nOf(pos.item)) return { item: pos.item, sample: pos.sample + 1 };
    for (let i = pos.item + 1; i < items.length; i++) {
      const first = (sheet.values[items[i].key] ?? []).findIndex((v) => v === null);
      if (first >= 0) return { item: i, sample: first };
    }
    return pos.item + 1 < items.length ? { item: pos.item + 1, sample: 0 } : null;
  };

  const go = (pos: CellPos | null) => {
    if (!pos) return;
    onActive(pos);
    onSelectItem(pos.item);
    const el = wrapRef.current?.querySelector<HTMLElement>(`[data-cell="${pos.item}-${pos.sample}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    el?.querySelector<HTMLInputElement>('input')?.focus();
  };

  /** Ô nhận số từ thiết bị / F9: ô đang chọn nếu còn trống, không thì ô trống đầu tiên. */
  const target = (): CellPos | null =>
    active && (sheet.values[items[active.item].key]?.[active.sample] ?? null) === null ? active : firstEmpty();

  // F9 / Shift+F9 — giả lập dụng cụ đo bấm gửi số vào ô đang chọn.
  useEffect(() => {
    if (!editable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F9') return;
      e.preventDefault();
      const pos = target();
      if (!pos) return;
      const it = items[pos.item];
      const v = simulateValue(it, `${Date.now()}|${pos.item}|${pos.sample}`, e.shiftKey ? 'ng' : 'ok');
      onSet(it, pos.sample, v, it.kind === 'measure' && it.tool ? 'device' : 'manual', tr('F9 (giả lập)', 'F9 (疑似)'));
      setDraft(null);
      go(next(pos));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Số thật từ thiết bị đang kết nối (bấm DATA) → ô đang chọn, rồi sang ô kế tiếp như F9.
  // `deviceAt`: vừa ghi một số thiết bị → bỏ phần chữ thiết bị gõ vào ô (draft, Enter, blur) để không ghi đè thành M.
  // `gattAt`: số vừa đến qua Web Bluetooth → chuỗi phím HID của cùng lần bấm DATA là bản trùng, bỏ.
  const deviceAt = useRef(0);
  const gattAt = useRef(0);
  const deviceTyping = () => Date.now() - deviceAt.current < 400;
  const applyDeviceValue = (value: number, viaGatt: boolean) => {
    const pos = target();
    if (!pos) return;
    const it = items[pos.item];
    if (it.kind !== 'measure') {
      toast(tr(`Ô đang chọn (#${it.no}) không nhận số đo — chọn ô của hạng mục đo kích thước`, `選択セル (#${it.no}) は数値を受け付けません`), true);
      return;
    }
    deviceAt.current = Date.now();
    if (viaGatt) gattAt.current = Date.now();
    onSet(it, pos.sample, value, 'device', linkDevice?.name);
    setDraft(null);
    go(next(pos));
  };
  useDeviceValues(editable, (value) => applyDeviceValue(value, true));

  // Thiết bị ghép cặp với Windows dạng bàn phím (HID): bấm DATA là một chuỗi số được "gõ" rất nhanh (< BURST_GAP_MS
  // giữa hai phím, người gõ không nhanh vậy), kết thúc bằng Enter (U-WAVE 0610038597 gõ "0.01⏎"). Nhận cả chuỗi
  // đó là một số từ thiết bị.
  const burst = useRef<{ chars: string; last: number; fast: boolean } | null>(null);
  const burstTimer = useRef(0);
  const applyRef = useRef(applyDeviceValue);
  applyRef.current = applyDeviceValue;
  useEffect(() => {
    if (!editable) return;
    const finish = () => {
      window.clearTimeout(burstTimer.current);
      const b = burst.current;
      burst.current = null;
      if (!b || !b.fast || b.chars.length < 3 || Date.now() - gattAt.current < 1500) return;
      const text = b.chars.replace(',', '.');
      if (!/^[+-]?\d+(\.\d+)?$/.test(text)) return;
      const value = Number(text);
      applyRef.current(value, false);
      useDeviceLink.getState().noteValue(value);
    };
    const onKey = (e: KeyboardEvent) => {
      const now = performance.now();
      const b = burst.current;
      // Ghi lại khoảng cách giữa các phím (xem trong console: window.__hidKeys) để chỉnh ngưỡng theo thiết bị thật.
      const log = ((window as unknown as { __hidKeys?: string[] }).__hidKeys ??= []);
      log.push(`${e.key}@${b ? Math.round(now - b.last) : '-'}`);
      if (log.length > 60) log.splice(0, log.length - 60);
      const quick = !!b && now - b.last < BURST_GAP_MS;
      if (e.key === 'Enter' || e.key === 'Tab') {
        if (quick && b!.fast && b!.chars.length >= 2) {
          e.preventDefault();
          e.stopPropagation();
          finish();
        }
        return;
      }
      if (e.key.length !== 1 || !/[0-9.,+-]/.test(e.key) || e.ctrlKey || e.altKey || e.metaKey) {
        burst.current = null;
        return;
      }
      burst.current = quick ? { chars: b!.chars + e.key, last: now, fast: b!.fast } : { chars: e.key, last: now, fast: true };
      window.clearTimeout(burstTimer.current);
      burstTimer.current = window.setTimeout(finish, BURST_GAP_MS * 3);
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.clearTimeout(burstTimer.current);
    };
     
  }, [editable]);

  const firstEmpty = (): CellPos | null => {
    for (let i = 0; i < items.length; i++) {
      const s = (sheet.values[items[i].key] ?? []).findIndex((v) => v === null);
      if (s >= 0) return { item: i, sample: s };
    }
    return null;
  };

  const commit = (pos: CellPos, text: string) => {
    const it = items[pos.item];
    const t = text.trim().replace(',', '.');
    if (t === '') onSet(it, pos.sample, null, 'manual');
    else if (/^-?\d+(\.\d+)?$/.test(t)) onSet(it, pos.sample, Number(t), 'manual');
    setDraft(null);
  };

  return (
    <div className="grid-wrap panel" ref={wrapRef}>
      <table className="mgrid">
        <thead>
          <tr>
            <th className="rowh">{mold && sheet.cavs ? tr('Mẫu · CAV', 'No. · CAV') : tr('Mẫu', 'No.')}</th>
            {items.map((it, i) => (
              <th key={it.key} className={`item-head ${selectedItem === i ? 'sel' : ''}`} onClick={() => onSelectItem(i)} title={it.name}>
                <div className="flex items-center justify-center gap-1">
                  <span className="ih-no">#{it.no}</span>
                  {onGuide && (
                    <button
                      type="button"
                      className="act-btn"
                      style={{ width: 20, height: 20, borderRadius: 5, opacity: guideFor?.(it) ? 1 : 0.35 }}
                      title={guideFor?.(it) ? tr('Hướng dẫn đo', '測定手順') : tr('Chưa có hướng dẫn đo', '測定手順なし')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onGuide(it);
                      }}
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z" /><path d="M8 7h8M8 11h6" /></svg>
                    </button>
                  )}
                  {onCapability && it.kind === 'measure' && (
                    <button
                      type="button"
                      className="act-btn"
                      style={{ width: 20, height: 20, borderRadius: 5 }}
                      title={tr('Xem biểu đồ năng lực', '工程能力チャートを表示')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCapability(it);
                      }}
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 5-6" /></svg>
                    </button>
                  )}
                </div>
                <div className="ih-name">{it.name}</div>
                <div className="ih-tool" style={{ color: 'var(--accent)' }}>n = {nOf(i)}</div>
                <div className="ih-spec">{it.spec}</div>
                {it.tool && (
                  <div className="ih-tool">
                    {it.tool}
                    {linkDevice && it.kind === 'measure' && toolMatchesType(it.tool, linkDevice.typeId) && (
                      <span title={linkDevice.name} style={{ color: linked ? 'var(--success)' : 'var(--muted)', fontWeight: 700 }}> · {linked ? '●' : '○'} {linkDevice.config.deviceName || linkDevice.code}</span>
                    )}
                  </div>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: n }, (_, k) => (
            <tr key={k}>
              <td className="rowh">
                {mold && sheet.cavs && k < sheet.cavs.length ? (
                  <div className="flex items-center justify-center gap-1">
                    <span>{k + 1}</span>
                    {editable && onCav ? (
                      <select
                        className={`cav-sel numeric ${sheet.cavs[k] == null ? 'empty' : ''}`}
                        value={sheet.cavs[k] ?? ''}
                        title={tr('CAV của mẫu này', 'このサンプルの CAV')}
                        onChange={(e) => onCav(k, e.target.value === '' ? null : Number(e.target.value))}
                      >
                        <option value="">—</option>
                        {mold.cavs.map((c) => (
                          <option key={c} value={c}>{cavLabel(c)}{mold.stoppedCavs.includes(c) ? ` (${tr('ngừng', '停止')})` : ''}</option>
                        ))}
                      </select>
                    ) : (
                      <span className={`cav-tag numeric ${sheet.cavs[k] == null ? 'empty' : ''}`}>{sheet.cavs[k] != null ? cavLabel(sheet.cavs[k]!) : '—'}</span>
                    )}
                  </div>
                ) : (
                  k + 1
                )}
              </td>
              {items.map((it, i) => {
                if (k >= nOf(i)) return <td key={it.key} className="cell" style={{ background: 'rgba(148,163,184,0.05)' }} />;
                const v = sheet.values[it.key]?.[k] ?? null;
                const src = sheet.sources[it.key]?.[k] ?? null;
                const verdict = judgeValue(it, v);
                const isActive = active?.item === i && active.sample === k;
                const cls = `cell ${isActive ? 'active' : ''} ${verdict ? `v-${verdict}` : ''}`;
                if (it.kind === 'confirm') {
                  return (
                    <td
                      key={it.key}
                      className={cls}
                      data-cell={`${i}-${k}`}
                      style={v !== null ? { cursor: 'pointer' } : undefined}
                      onClick={(e) => {
                        onActive({ item: i, sample: k });
                        onSelectItem(i);
                        if (v !== null) setTraceAt({ pos: { item: i, sample: k }, anchor: e.currentTarget });
                      }}
                    >
                      <div className="confirm-btns">
                        <button type="button" disabled={!editable || v !== null} className={v === 'OK' ? 'on-ok' : ''} onClick={() => onSet(it, k, 'OK', 'manual')}>OK</button>
                        <button type="button" disabled={!editable || v !== null} className={v === 'NG' ? 'on-ng' : ''} onClick={() => onSet(it, k, 'NG', 'manual')}>NG</button>
                      </div>
                    </td>
                  );
                }
                const shown = draft && draft.pos.item === i && draft.pos.sample === k ? draft.text : v === null ? '' : String(v);
                return (
                  <td
                    key={it.key}
                    className={cls}
                    data-cell={`${i}-${k}`}
                    onClick={(e) => v !== null && setTraceAt({ pos: { item: i, sample: k }, anchor: e.currentTarget })}
                  >
                    <input
                      value={shown}
                      readOnly={!editable || v !== null}
                      style={v !== null ? { cursor: 'pointer' } : undefined}
                      inputMode="decimal"
                      onFocus={() => { onActive({ item: i, sample: k }); onSelectItem(i); }}
                      onChange={(e) => v === null && !deviceTyping() && setDraft({ pos: { item: i, sample: k }, text: e.target.value })}
                      onBlur={() => !deviceTyping() && draft && draft.pos.item === i && draft.pos.sample === k && commit(draft.pos, draft.text)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (deviceTyping()) {
                            e.preventDefault();
                            return;
                          }
                          if (draft) commit({ item: i, sample: k }, draft.text);
                          go(next({ item: i, sample: k }));
                        }
                      }}
                    />
                    {src && v !== null && <span className={`src ${src === 'device' ? 'dev' : ''}`}>{src === 'device' ? 'D' : 'M'}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="rowh">{tr('Đánh giá', '判定')}</td>
            {items.map((it) => {
              const w = worstOf((sheet.values[it.key] ?? []).map((v) => judgeValue(it, v)));
              return (
                <td key={it.key}>
                  {w ? <span className={w === 'ng' ? 'val-out' : w === 'warn' ? 'val-warn' : ''} style={w === 'ok' ? { color: 'var(--success)', fontWeight: 700 } : undefined}>{SYMBOL[w]}</span> : <span className="muted">—</span>}
                </td>
              );
            })}
          </tr>
        </tfoot>
      </table>
      {traceAt && (() => {
        const it = items[traceAt.pos.item];
        const t = traceOf(sheet, it.key, traceAt.pos.sample);
        if (!t?.current) return null;
        return (
          <CellTracePopover
            key={`${traceAt.pos.item}-${traceAt.pos.sample}`}
            anchor={traceAt.anchor}
            sheet={sheet}
            item={it}
            sample={traceAt.pos.sample}
            trace={t}
            canRemeasure={editable && !!onRemeasure}
            onClose={() => setTraceAt(null)}
            onRemeasure={(reason) => {
              onRemeasure?.(it, traceAt.pos.sample, reason);
              setTraceAt(null);
              go(traceAt.pos);
            }}
          />
        );
      })()}
    </div>
  );
}
