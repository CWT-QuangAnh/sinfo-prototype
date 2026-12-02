import { Link } from 'react-router-dom';

const DASH = '—';

/**
 * One label/value cell in a phiếu header meta grid (IQC + OQC). Extracted verbatim from the
 * identical `Meta` of PhieuHeader and OqcPhieuHeader; an empty/null/'' value renders as an
 * em-dash. Date formatting stays at each header (IQC uses dots, OQC uses slashes) — callers pass
 * an already-formatted string, so this component is format-agnostic.
 *
 * When `to` is given (and the value is present), the value becomes a router Link — e.g. the OQC
 * Model cell deep-links to the lots list pre-filtered by that model.
 */
export default function PhieuMetaField({
  label,
  value,
  color,
  labelColor,
  to,
}: {
  label: string;
  value: string | number | null;
  color?: string;
  labelColor?: string;
  to?: string;
}) {
  const shown = value === null || value === undefined || value === '' ? DASH : value;
  const valueCls = 'numeric font-semibold mt-0.5';
  const valueStyle = { color: color ?? 'var(--text)' };
  return (
    <div>
      <div
        className="text-[10px] uppercase tracking-wider"
        style={{ color: labelColor ?? 'var(--muted-2)' }}
      >
        {label}
      </div>
      {to && shown !== DASH ? (
        <Link to={to} className={`${valueCls} block hover:underline`} style={valueStyle}>
          {shown}
        </Link>
      ) : (
        <div className={valueCls} style={valueStyle}>
          {shown}
        </div>
      )}
    </div>
  );
}
