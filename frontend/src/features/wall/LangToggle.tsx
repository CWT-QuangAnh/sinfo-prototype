import { useTranslation } from 'react-i18next';

const LANGS = ['vi', 'ja'] as const;
type Lang = (typeof LANGS)[number];

export default function LangToggle() {
  const { t, i18n } = useTranslation();
  const current = i18n.language as Lang;
  return (
    <div className="flex flex-col gap-1.5">
      {LANGS.map((lng) => (
        <button
          key={lng}
          type="button"
          onClick={() => i18n.changeLanguage(lng)}
          className={`lang-chip chip ${current === lng ? 'chip-cyan active' : 'chip-ghost'}`}
          style={{ padding: '2px 12px', fontSize: '12px' }}
        >
          {t(`wall.lang.${lng}`)}
        </button>
      ))}
    </div>
  );
}
