import { useTranslation } from 'react-i18next';

/** Shown at the top of a settings section when the current user is not an Admin. */
export default function ReadOnlyBanner() {
  const { t } = useTranslation();
  return (
    <div
      className="help"
      style={{
        marginBottom: 14,
        padding: '8px 12px',
        borderRadius: 8,
        background: 'rgba(148,163,184,0.08)',
        border: '1px solid rgba(148,163,184,0.2)',
        color: 'var(--muted)',
      }}
    >
      {t('settings.readonly.hint')}
    </div>
  );
}
