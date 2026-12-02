import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/**
 * BẢN DEMO — nút chuyển Phase 1 ⇄ Phase 2. Phase 2 nằm ngay trong app này (route /p2/…), cùng giao diện
 * và dữ liệu mock với Phase 1. Ở màn Phase 1 nút ghi "Phase 2", ở màn Phase 2 nút ghi "Phase 1".
 * Style tự chứa (inline) để dùng chung cho header Wall, thanh trên các màn chi tiết và Cài đặt.
 */
export default function Phase2Switch({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const inPhase2 = pathname === '/p2' || pathname.startsWith('/p2/');
  const lg = size === 'lg';
  const title = inPhase2 ? t('phaseSwitch.toPhase1') : t('phaseSwitch.toPhase2');
  return (
    <Link
      to={inPhase2 ? '/' : '/p2'}
      title={title}
      aria-label={title}
      className="phase2-switch"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        height: lg ? 40 : 36,
        padding: lg ? '0 16px' : '0 14px',
        borderRadius: 10,
        border: '1px solid var(--accent)',
        background: 'rgba(56,189,248,0.10)',
        color: 'var(--accent)',
        fontWeight: 700,
        fontSize: lg ? 16 : 14,
        letterSpacing: '0.04em',
        whiteSpace: 'nowrap',
        textDecoration: 'none',
        boxShadow: '0 0 12px rgba(56,189,248,0.18)',
      }}
    >
      {inPhase2 && (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
      )}
      {inPhase2 ? t('phaseSwitch.labelPhase1') : t('phaseSwitch.label')}
      {!inPhase2 && (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      )}
    </Link>
  );
}
