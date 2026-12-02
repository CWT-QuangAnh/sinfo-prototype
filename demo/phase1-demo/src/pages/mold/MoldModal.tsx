// MoldModal — mockup/detail-mold.html detail overlay, MINUS the 'Khuyến nghị' recommendation card and
// the Lịch sử ép / Tạo phiếu bảo trì buttons (no backing data/behaviour — fabrication guard).
import { useTranslation } from 'react-i18next';
import type { MoldRow } from '@/api/mold/types';
import { DASH, formatCav, formatRatio, formatRemaining, formatShots, STATUS_CHIP_CLASS } from './format';
import ModalShell from '@/components/common/ModalShell';

export default function MoldModal({ row, onClose }: { row: MoldRow; onClose: () => void }) {
  const { t } = useTranslation();

  const m = (k: string) => t(`mold.overview.modal.${k}`);

  return (
    <ModalShell onClose={onClose} labelledBy="mold-modal-title" maxWidth={760}>
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            {row.supplierCode ?? row.supplierName ?? DASH} · {row.model ?? DASH}
          </div>
          <h3 id="mold-modal-title" className="text-xl font-bold mt-1 numeric" style={{ color: 'var(--accent)' }}>
            {row.drawingCode}
          </h3>
          <div className="text-sm mt-1 numeric" style={{ color: 'var(--muted)' }}>
            {m('asset')}: {row.assetNo ?? DASH} · {row.partType ?? DASH}
          </div>
        </div>
        <button className="btn btn-ghost" onClick={onClose}>
          {m('close')}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('supplier')}
          </div>
          <div className="font-semibold mt-1">{row.supplierCode ?? row.supplierName ?? DASH}</div>
        </div>
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('model')}
          </div>
          <div className="font-semibold mt-1">{row.model ?? DASH}</div>
        </div>
        <div className="stat-card p-3 text-center">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('cav')}
          </div>
          <div className="numeric font-bold text-xl mt-1">{formatCav(row)}</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="stat-card p-3 text-center">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('current')}
          </div>
          <div className="numeric font-bold text-xl mt-1">{formatShots(row.currentShots)}</div>
        </div>
        <div className="stat-card p-3 text-center">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('max')}
          </div>
          <div className="numeric font-bold text-xl mt-1">{formatShots(row.targetShots)}</div>
        </div>
        <div className="stat-card p-3 text-center">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('remaining')}
          </div>
          <div className="numeric font-bold text-xl mt-1">{formatRemaining(row)}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('ratio')}
          </div>
          <div className="numeric font-semibold mt-1">{formatRatio(row.percent)}</div>
        </div>
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('status')}
          </div>
          <div className="mt-1">
            <span className={STATUS_CHIP_CLASS[row.status]}>
              {t(`mold.overview.status.${row.status}`)}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 mb-4">
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('statusText')}
          </div>
          <div className="mt-1">{row.statusText ?? DASH}</div>
        </div>
      </div>

      <div className="stat-card p-4">
        <div className="text-xs uppercase tracking-wider mb-2" style={{ color: 'var(--muted)' }}>
          {m('name')}
        </div>
        <div>{row.partName ?? DASH}</div>
      </div>
    </ModalShell>
  );
}
