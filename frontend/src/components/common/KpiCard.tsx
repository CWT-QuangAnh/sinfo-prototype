/**
 * One KPI stat card for the IQC / OQC monthly overview strip. Extracted verbatim from the
 * identical inner `Card` of KpiStrip and OqcKpiStrip; each strip keeps its own outer grid
 * (5 vs 4 cards), labels, testids and DASH logic. (PlanOverviewPage's KPI card is intentionally
 * different — text-4xl, no testid — and is NOT this component.)
 */
export default function KpiCard({
  label,
  value,
  card,
  tone,
  testid,
  onClick,
  title,
}: {
  label: string;
  value: number | string;
  card: string;
  tone: string;
  testid?: string;
  /** When given the card becomes a drill-down button (jumps to the tab/filter behind the number). */
  onClick?: () => void;
  title?: string;
}) {
  const body = (
    <>
      <div className="text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
        {label}
      </div>
      <div className={`numeric text-3xl font-bold mt-1 ${tone}`} data-testid={testid}>
        {value}
      </div>
    </>
  );

  // Cards without a drill-down target stay plain divs — only the actionable ones get button
  // semantics, so keyboard/screen-reader users aren't offered tab stops that do nothing.
  if (!onClick) return <div className={`stat-card ${card} p-4`}>{body}</div>;

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`stat-card stat-card-link ${card} p-4 text-left w-full`}
    >
      {body}
    </button>
  );
}
