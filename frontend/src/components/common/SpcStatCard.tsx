/**
 * One capability stat card for the IQC / OQC SPC pane. Extracted verbatim from the identical
 * `StatCard` of SpcPane and OqcSpcPane (which mirror SpcTab's Stat helper). The IPQC SPC stat card
 * is intentionally different (text-2xl) and is NOT this component.
 */
export default function SpcStatCard({
  label,
  value,
  extraClass = '',
  hint,
}: {
  label: string;
  value: string;
  extraClass?: string;
  hint?: string;
}) {
  return (
    <div className={`stat-card p-4 ${extraClass}`}>
      <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
        {label}
      </div>
      <div className="numeric text-3xl font-bold mt-1">{value}</div>
      {hint && (
        <div className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
          {hint}
        </div>
      )}
    </div>
  );
}
