/**
 * The "live feed" tab button (a divider + a pulsing button) shared by the IQC and OQC overview tab
 * bars, which rendered it identically apart from the label/title i18n keys. The flex spacer that
 * pushes it to the right edge stays at the CALLER, so right-alignment is unchanged.
 */
export default function LiveTabButton({
  active,
  onClick,
  label,
  title,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  title: string;
}) {
  return (
    <>
      <div style={{ width: 1, height: 26, background: 'var(--border)', alignSelf: 'center' }} />
      <button onClick={onClick} className={`tab tab-live ${active ? 'active' : ''}`} title={title}>
        <svg
          className="live-ico"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 12h4l3 8 4-16 3 8h4" />
        </svg>
        {label}
        <span className="live-dot" />
      </button>
    </>
  );
}
