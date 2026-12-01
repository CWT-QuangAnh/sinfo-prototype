import { type ReactNode } from 'react';

/**
 * Labeled filter cell (an uppercase label above a control) used by the OQC overview filter bars
 * (OqcFeedPane + OqcListPane). Extracted verbatim from their identical local `Field`. The IQC panes
 * keep their own inline labels (several differ — e.g. a non-breaking-space label) and do NOT use this.
 */
export default function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="text-xs uppercase tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
        {label}
      </label>
      {children}
    </div>
  );
}
