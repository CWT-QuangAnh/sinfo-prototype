import { useEffect } from 'react';
import { create } from 'zustand';
import type { InspType, P2Sheet, SheetStatus, Verdict } from '../types';
import { useTr, type Tr } from '../i18n';
import { SYMBOL } from '../logic';

// ─── Nhãn trạng thái / loại ──────────────────────────────────────────────────

export const STATUS_LABEL: Record<SheetStatus, [string, string]> = {
  waiting: ['Chờ đo', '測定待ち'],
  measuring: ['Đang đo', '測定中'],
  leader: ['Chờ Leader duyệt', 'リーダー承認待ち'],
  manager: ['Chờ Manager duyệt', 'マネージャー承認待ち'],
  approved: ['Đã duyệt', '承認済み'],
};

const STATUS_CHIP: Record<SheetStatus, string> = {
  waiting: 'chip-pending',
  measuring: 'chip-yellow',
  leader: 'chip-cyan',
  manager: 'chip-cyan',
  approved: 'chip-green',
};

export function StatusChip({ sheet }: { sheet: Pick<P2Sheet, 'status' | 'returned'> }) {
  const tr = useTr();
  return (
    <span className={`chip ${STATUS_CHIP[sheet.status]}`}>
      {tr(...STATUS_LABEL[sheet.status])}
      {sheet.returned && sheet.status === 'measuring' ? ` · ${tr('đo lại', '再測定')}` : ''}
    </span>
  );
}

const TYPE_CHIP: Record<InspType, string> = { IQC: 'chip-cyan', IPQC: 'chip-yellow', OQC: 'chip-green' };
export const TypeChip = ({ type }: { type: InspType }) => <span className={`chip ${TYPE_CHIP[type]}`}>{type}</span>;

export function VerdictMark({ v }: { v: Verdict | null }) {
  if (!v) return <span className="muted">—</span>;
  const cls = v === 'ng' ? 'chip-red' : v === 'warn' ? 'chip-yellow' : 'chip-green';
  return <span className={`chip ${cls}`}>{SYMBOL[v]} {v === 'ng' ? 'NG' : v === 'warn' ? '△' : 'OK'}</span>;
}

export const partnerLabel = (tr: Tr, type: InspType) =>
  type === 'IQC' ? tr('NCC', '仕入先') : type === 'OQC' ? tr('Khách hàng', '顧客') : tr('Công đoạn', '工程');

// ─── Thanh duyệt: Đo → Leader → Manager ──────────────────────────────────────

export function ApprovalSteps({ status }: { status: SheetStatus }) {
  const tr = useTr();
  const order: SheetStatus[] = ['measuring', 'leader', 'manager', 'approved'];
  const at = status === 'waiting' ? 0 : order.indexOf(status);
  const steps: [string, string][] = [
    ['Đo', '測定'],
    ['Leader duyệt', 'リーダー承認'],
    ['Manager duyệt', 'マネージャー承認'],
  ];
  return (
    <div className="p2-steps">
      {steps.map((s, i) => (
        <div key={i} className="flex items-center">
          {i > 0 && <span className="p2-step-line" />}
          <span className={`p2-step ${i < at ? 'done' : i === at ? 'current' : ''}`}>
            <span className="dot-n">{i < at ? '✓' : i + 1}</span>
            {tr(...s)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Toast ───────────────────────────────────────────────────────────────────

const useToastStore = create<{ msg: string | null; err: boolean; n: number; show: (m: string, err?: boolean) => void; hide: () => void }>((set) => ({
  msg: null,
  err: false,
  n: 0,
  show: (msg, err = false) => set((s) => ({ msg, err, n: s.n + 1 })),
  hide: () => set({ msg: null }),
}));

/** Dấu bắt buộc nhập sau nhãn trường. */
export const Req = () => (
  <span aria-hidden style={{ color: 'var(--danger)', fontWeight: 700, marginLeft: 3 }}>*</span>
);

export const toast = (msg: string, err = false) => useToastStore.getState().show(msg, err);

export function Toaster() {
  const { msg, err, n, hide } = useToastStore();
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(hide, 3200);
    return () => clearTimeout(t);
  }, [msg, n, hide]);
  return msg ? <div className={`p2-toast ${err ? 'err' : ''}`} role="status">{msg}</div> : null;
}

/** dd/mm/yyyy hh:mm */
export const fmtDateTime = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};
