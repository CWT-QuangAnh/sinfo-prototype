import { useTranslation } from 'react-i18next';
import ModalShell from '@/components/common/ModalShell';
import { usePlanDayLots } from '@/api/plan/dayLots';
import type { PlanDayLot, PlanVertical } from '@/api/plan/types';

const DASH = '—';

/** Verdict → chip tone. PENDING (chưa có kết quả) is deliberately grey, not yellow: an unmeasured lô
 *  is not "đang đo" — the row's Đang đo count would say so. */
const TONE: Record<PlanDayLot['status'], string> = {
  OK: 'green',
  NG: 'red',
  CHECKING: 'yellow',
  PENDING: 'gray',
};

/**
 * "Danh sách lô đo" behind one day cell of the plan table — opened by clicking that day's IQC or OQC
 * numbers. It answers the question the table can't: a row reading "Plan 10 / Done 9" names which ten
 * lô were planned and which one has no result yet.
 *
 * One table serves both verticals, with per-vertical column labels: the two feeds carry the same five
 * ideas under different Excel headers (Mã linh kiện/NCC vs Mã hàng/KH), so a second table would be the
 * same component twice. The vertical is echoed in the title so the modal can never be misread as the
 * other lane's list.
 */
export default function PlanDayLotsModal({
  date,
  vertical,
  onClose,
}: {
  date: string;
  vertical: PlanVertical;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data, isLoading, isError } = usePlanDayLots(date, vertical);
  const ddmm = `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  const lots = data?.lots ?? [];

  return (
    <ModalShell onClose={onClose} labelledBy="plan-day-lots-title" maxWidth={860} id="plan-day-lots-modal">
      <div className="flex items-center justify-between mb-4 gap-4">
        <h2 id="plan-day-lots-title" className="text-lg font-semibold">
          {t('plan.detail.lots.title', { vertical: vertical.toUpperCase(), date: ddmm })}
        </h2>
        {/* The count is stated here so the modal can be checked against the Plan cell that opened it. */}
        <span className="text-xs" style={{ color: 'var(--muted)' }}>
          {t('plan.detail.lots.count', { count: lots.length })}
        </span>
      </div>

      <div style={{ maxHeight: '52vh', overflowY: 'auto' }}>
        <table className="detail" data-testid="plan-day-lots-table">
          <thead>
            <tr>
              <th style={{ width: 40 }} className="center">
                #
              </th>
              <th>{t(`plan.detail.lots.col.code_${vertical}`)}</th>
              <th>{t('plan.detail.lots.col.name')}</th>
              <th>{t(`plan.detail.lots.col.partner_${vertical}`)}</th>
              <th>{t(`plan.detail.lots.col.ref_${vertical}`)}</th>
              <th className="num">{t('plan.detail.lots.col.qty')}</th>
              <th className="center">{t('plan.detail.lots.col.status')}</th>
            </tr>
          </thead>
          <tbody>
            {lots.map((lot, i) => (
              <tr key={`${lot.code}-${lot.ref}-${i}`}>
                <td className="center numeric" style={{ color: 'var(--muted)' }}>
                  {i + 1}
                </td>
                <td style={{ fontWeight: 600 }}>
                  {lot.code || DASH}
                  {/* The second code sits under the first, not in its own column: both name the same
                      item, and two columns would read as two different things. */}
                  {lot.code2 && (
                    <div style={{ fontWeight: 400, fontSize: 12, color: 'var(--muted)' }}>{lot.code2}</div>
                  )}
                </td>
                <td style={{ color: 'var(--muted)' }}>{lot.name || DASH}</td>
                <td>{lot.partner || DASH}</td>
                <td style={{ color: 'var(--muted)' }}>{lot.ref || DASH}</td>
                <td className="num numeric">{lot.qty ?? DASH}</td>
                <td className="center">
                  <span className={`chip chip-${TONE[lot.status]}`}>
                    {t(`plan.detail.lots.status.${lot.status.toLowerCase()}`)}
                  </span>
                </td>
              </tr>
            ))}
            {lots.length === 0 && (
              <tr>
                <td colSpan={7} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                  {isLoading
                    ? t('common.label.loading')
                    : isError
                      ? t('plan.detail.lots.error')
                      : t('plan.detail.lots.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end mt-4">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {t('plan.detail.lots.close')}
        </button>
      </div>
    </ModalShell>
  );
}
