// ComplaintModal — mockup/detail-claim.html detail overlay, MINUS the 'Hành động xử lý' card and
// the Email NCC / Cập nhật trạng thái buttons (no backing data/behaviour — fabrication guard).
import { useTranslation } from 'react-i18next';
import type { ClaimCategory, ComplaintRow } from '@/api/claim/types';
import { DASH, formatDate, formatRate } from './format';
import AttachmentSection from '@/components/attachments/AttachmentSection';
import ModalShell from '@/components/common/ModalShell';

const CHIP_CLASS: Record<ClaimCategory, string> = {
  CLAIM: 'chip chip-red',
  QUALITY_INFO: 'chip chip-yellow',
  COOPERATION: 'chip chip-cyan',
};

export default function ComplaintModal({ row, onClose }: { row: ComplaintRow; onClose: () => void }) {
  const { t } = useTranslation();

  const m = (k: string) => t(`claim.overview.modal.${k}`);

  return (
    <ModalShell onClose={onClose} labelledBy="complaint-modal-title" maxWidth={760}>
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            {formatDate(row.occurredDate)} · {t(`claim.category.${row.category}`)}
          </div>
          <h3 id="complaint-modal-title" className="text-xl font-bold mt-1 numeric" style={{ color: 'var(--accent)' }}>
            {row.productCode ?? DASH}
          </h3>
          <div className="text-sm mt-1 numeric" style={{ color: 'var(--muted)' }}>
            {m('customerCode')}: {row.customerPartCode ?? DASH} · {m('lot')} {row.lotNo ?? DASH}
          </div>
        </div>
        <button className="btn btn-ghost" onClick={onClose}>
          {m('close')}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('customer')}
          </div>
          <div className="font-semibold mt-1">{row.customerCode ?? DASH}</div>
        </div>
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('category')}
          </div>
          <div className="mt-1">
            <span className={CHIP_CLASS[row.category]}>{t(`claim.category.${row.category}`)}</span>
          </div>
        </div>
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('rate')}
          </div>
          <div className="font-semibold mt-1 numeric">{formatRate(row)}</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="stat-card p-3 text-center">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('count')}
          </div>
          <div className="numeric font-bold text-xl mt-1">{row.occurrenceCount}</div>
        </div>
        <div className="stat-card p-3 text-center">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('totalMonth')}
          </div>
          <div className="numeric font-bold text-xl mt-1">{row.totalMonth ?? DASH}</div>
        </div>
        <div className="stat-card p-3 text-center">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('totalYear')}
          </div>
          <div className="numeric font-bold text-xl mt-1">{row.totalYear ?? DASH}</div>
        </div>
      </div>

      <div className="stat-card p-4">
        <div className="text-xs uppercase tracking-wider mb-2" style={{ color: 'var(--muted)' }}>
          {m('defect')}
        </div>
        <div>{row.defectName ?? DASH}</div>
      </div>

      <AttachmentSection ownerType="complaints" recordId={row.id} />
    </ModalShell>
  );
}
