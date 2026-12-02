import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import './iqc.css';
import Phase2Switch from '@/components/common/Phase2Switch';

interface Props {
  /** Trailing breadcrumb label (current page), e.g. "IQC" or a lot number. */
  current: ReactNode;
  /** Optional middle breadcrumb crumb (e.g. IQC → /iqc) inserted between "Sinfonia QC" and `current`. */
  parent?: { label: ReactNode; to: string };
  /** Back-button target + label/title. Defaults to the app dashboard ("/"). */
  backTo?: string;
  backLabel?: ReactNode;
  backTitle?: string;
  /** When set, the back control runs this instead of navigating to `backTo` — used by the lot detail
   *  to history-back to the originating tab/month/filters rather than the default list. */
  onBack?: () => void;
  /** Optional right-aligned topnav slot for page-level actions. */
  actions?: ReactNode;
  /** Dark-screen wrapper class. Defaults to 'iqc-screen'; IPQC pages pass 'ipqc-screen' (the only
   *  thing that differed in the former IpqcShell). The matching <vertical>.css must be imported by
   *  the page so its scoped rules are in the bundle. */
  screenClass?: string;
  children: ReactNode;
}

/**
 * Standalone dark chrome for the IQC pages, ported from mockup/detail-iqc.html's topnav + breadcrumb.
 * These pages render OUTSIDE the (light) AppLayout — like WallPage — so the mockup's full-dark,
 * top-nav layout is reproduced 1:1 rather than nested in the sidebar shell.
 */
export default function IqcShell({
  current,
  parent,
  backTo,
  backLabel,
  backTitle,
  onBack,
  actions,
  screenClass = 'iqc-screen',
  children,
}: Props) {
  const { t } = useTranslation();
  const backInner = (
    <>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M15 18l-6-6 6-6" />
      </svg>
      {backLabel ?? t('nav.dashboard')}
    </>
  );
  return (
    <div className={`${screenClass} min-h-screen`}>
      <header className="topnav">
        <div className="max-w-[1600px] mx-auto flex items-center gap-4 px-8 py-4">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="btn btn-ghost"
              title={backTitle ?? t('iqc.back_dashboard')}
            >
              {backInner}
            </button>
          ) : (
            <Link to={backTo ?? '/'} className="btn btn-ghost" title={backTitle ?? t('iqc.back_dashboard')}>
              {backInner}
            </Link>
          )}
          <div className="breadcrumb">
            <Link to="/">Sinfonia QC</Link>
            <span className="sep">/</span>
            {parent && (
              <>
                <Link to={parent.to}>{parent.label}</Link>
                <span className="sep">/</span>
              </>
            )}
            <span style={{ color: 'var(--text)' }}>{current}</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {actions}
            <Phase2Switch />
          </div>
        </div>
      </header>
      <main className="max-w-[1600px] mx-auto px-8 py-6">{children}</main>
    </div>
  );
}
