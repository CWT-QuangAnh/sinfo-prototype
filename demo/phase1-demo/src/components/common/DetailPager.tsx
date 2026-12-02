import { useTranslation } from 'react-i18next';
import { PageMeta } from '@/types/api';

type Props = {
  meta: PageMeta;
  onPrev: () => void;
  onNext: () => void;
};

/**
 * Detail-screen pager, matching the IQC "Phiếu kiểm tra" (ChecklistPane) style: page info + row
 * range on the left, ghost `‹ Trước` / `Sau ›` buttons on the right. Includes its own border-top
 * container and self-gates. Renders whenever there are rows (even a single page), so an empty
 * result shows no stranded pager. Kept separate from the master-page `Pagination` (light theme).
 */
export function DetailPager({ meta, onPrev, onNext }: Props) {
  const { t } = useTranslation();
  if (!meta || meta.totalElements <= 0) return null;

  return (
    <div
      className="px-4 py-3 flex items-center justify-between flex-wrap gap-2"
      style={{ borderTop: '1px solid var(--border)' }}
    >
      <span className="text-xs" style={{ color: 'var(--muted)' }}>
        {t('common.pagination.page', { current: meta.page + 1, total: meta.totalPages })}
        {' · '}
        {t('common.pagination.count', {
          from: meta.page * meta.size + 1,
          to: meta.page * meta.size + meta.numberOfElements,
          total: meta.totalElements,
        })}
      </span>
      <div className="flex items-center gap-2">
        <button className="btn btn-ghost" disabled={meta.first} onClick={onPrev}>
          {'‹ '}
          {t('common.pagination.prev')}
        </button>
        <button className="btn btn-ghost" disabled={meta.last} onClick={onNext}>
          {t('common.pagination.next')}
          {' ›'}
        </button>
      </div>
    </div>
  );
}
