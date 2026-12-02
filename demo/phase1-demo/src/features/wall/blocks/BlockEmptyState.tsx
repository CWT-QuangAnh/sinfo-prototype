import { useTranslation } from 'react-i18next';

/** Honest filler for blocks whose backend does not exist yet. NOT fake data — a labelled placeholder. */
export default function BlockEmptyState() {
  const { t } = useTranslation();
  return (
    <div className="h-full grid place-items-center text-center" style={{ color: 'var(--muted-2)' }}>
      <div>
        <div className="text-sm" style={{ color: 'var(--muted)' }}>{t('wall.empty.title')}</div>
        <div className="text-xs mt-1 opacity-70">{t('wall.empty.hint')}</div>
      </div>
    </div>
  );
}
