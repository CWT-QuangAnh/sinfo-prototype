// BtclIncidentModal — mockup/detail-btcl.html detail overlay, MINUS the fabricated
// 'Hành động xử lý' card + Email NCC button (no backing data — fabrication guard).
// Shows only the real BTCL/TTCL fields the parser populates.
import { useTranslation } from 'react-i18next';
import type { BtclIncidentRow } from '@/api/btcl/types';
import { DASH, formatDate } from './format';
import AttachmentSection from '@/components/attachments/AttachmentSection';
import ModalShell from '@/components/common/ModalShell';

export default function BtclIncidentModal({
  row,
  onClose,
}: {
  row: BtclIncidentRow;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  const m = (k: string) => t(`btcl.modal.${k}`);
  const category = row.category ? t(`btcl.category.${row.category}`) : DASH;

  return (
    <ModalShell onClose={onClose} labelledBy="btcl-modal-title" maxWidth={720}>
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            {formatDate(row.occurredOn)} · {row.type}
          </div>
          <h3
            id="btcl-modal-title"
            className="text-xl font-bold mt-1 numeric"
            style={{ color: 'var(--accent)' }}
          >
            {row.partCode ?? DASH}
          </h3>
          {row.partName && (
            <div className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
              {row.partName}
            </div>
          )}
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
          <div className="font-semibold mt-1">{row.supplierCode ?? DASH}</div>
        </div>
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('category')}
          </div>
          <div className="font-semibold mt-1">{category}</div>
        </div>
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('origin')}
          </div>
          <div className="font-semibold mt-1">{row.origin ?? DASH}</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('rate')}
          </div>
          <div className="font-semibold mt-1 numeric">{row.rateText ?? DASH}</div>
        </div>
        <div className="stat-card p-3">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('lot')}
          </div>
          <div className="font-semibold mt-1 numeric">{row.lotNoRaw ?? DASH}</div>
        </div>
        <div className="stat-card p-3 text-center">
          <div className="text-xs uppercase" style={{ color: 'var(--muted)' }}>
            {m('count')}
          </div>
          <div className="numeric font-bold text-xl mt-1">{row.occurrenceCount ?? DASH}</div>
        </div>
      </div>

      <div className="stat-card p-4 mb-3">
        <div className="text-xs uppercase tracking-wider mb-2" style={{ color: 'var(--muted)' }}>
          {m('defect')}
        </div>
        <div>{row.defectName ?? DASH}</div>
      </div>

      <div className="stat-card p-4">
        <div className="text-xs uppercase tracking-wider mb-2" style={{ color: 'var(--muted)' }}>
          {m('evaluation')}
        </div>
        <div>{row.evaluation ?? DASH}</div>
      </div>

      <AttachmentSection ownerType="btcl" recordId={row.id} />
    </ModalShell>
  );
}
