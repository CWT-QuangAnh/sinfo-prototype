import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ModalShell from '@/components/common/ModalShell';
import { useAuthStore } from '@/store/auth';
import { usePlanDayNote, useSavePlanDayNote } from '@/api/plan/notes';
import type { PlanVertical } from '@/api/plan/types';

export default function PlanDayModal({
  date,
  vertical,
  onClose,
}: {
  date: string;
  /** IQC and OQC are explained separately — the modal edits one vertical's note only. */
  vertical: PlanVertical;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const canEditNote = useAuthStore((s) => s.can('note.edit'));
  const { data } = usePlanDayNote(date, vertical);
  const save = useSavePlanDayNote(date, vertical);
  const [note, setNote] = useState('');

  useEffect(() => {
    setNote(data?.note ?? '');
  }, [data?.note]);

  const ddmm = `${date.slice(8, 10)}/${date.slice(5, 7)}`;

  return (
    <ModalShell onClose={onClose} labelledBy="plan-day-title" maxWidth={560} id="plan-day-modal">
      <h2 id="plan-day-title" className="text-lg font-semibold mb-4">
        {t('plan.detail.modal.title', { vertical: vertical.toUpperCase(), date: ddmm })}
      </h2>

      <textarea
        className="input w-full"
        data-testid="plan-day-note"
        rows={5}
        maxLength={2000}
        disabled={!canEditNote}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t('plan.detail.modal.placeholder')}
        // .iqc-screen .input pins height to 38px for filter rows — a textarea must grow instead.
        style={{ height: 'auto', minHeight: 130, resize: 'vertical' }}
      />

      <div className="flex justify-end gap-2 mt-3">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {t('common.button.cancel')}
        </button>
        {canEditNote && (
          <button
            type="button"
            className="btn btn-primary"
            data-testid="plan-day-note-save"
            disabled={save.isPending}
            onClick={() => save.mutate(note, { onSuccess: onClose })}
          >
            {save.isPending ? t('plan.detail.modal.saving') : t('plan.detail.modal.save')}
          </button>
        )}
      </div>
    </ModalShell>
  );
}
