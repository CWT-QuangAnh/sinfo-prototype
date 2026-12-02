import { useTranslation } from 'react-i18next';
import { PageMeta } from '@/types/api';

type Props = {
  meta: PageMeta;
  onPrev: () => void;
  onNext: () => void;
};

/** Shared pager for the master list pages. Renders nothing for a single page. */
export function Pagination({ meta, onPrev, onNext }: Props) {
  const { t } = useTranslation();
  if (meta.totalPages <= 1) return null;

  return (
    <div className="mt-4 flex items-center gap-3">
      <button
        onClick={onPrev}
        disabled={meta.first}
        className="px-3 py-1 border rounded disabled:opacity-50"
      >
        {t('common.pagination.prev')}
      </button>
      <span>
        {t('common.pagination.page', {
          current: meta.page + 1,
          total: meta.totalPages,
        })}
      </span>
      <button
        onClick={onNext}
        disabled={meta.last}
        className="px-3 py-1 border rounded disabled:opacity-50"
      >
        {t('common.pagination.next')}
      </button>
    </div>
  );
}
