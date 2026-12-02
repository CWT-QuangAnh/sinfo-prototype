import { MouseEvent, ReactNode } from 'react';

/** Wall tone vocabulary. `yellow` paints ORANGE (--warn) and `pending` paints the pale yellow — see the
 *  note above `.glow-green` in shared.css for why the names are stale. Choose by meaning, not by name. */
export type Tone = 'red' | 'yellow' | 'green' | 'cyan' | 'pending' | 'plan' | 'gray';

export function StatusChip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`status-chip status-chip-${tone}`}>{children}</span>;
}

export function GlowNumber({ tone, value, className = '' }: { tone?: Tone; value: ReactNode; className?: string }) {
  return <span className={`${tone ? `glow-${tone}` : ''} numeric ${className}`}>{value}</span>;
}

export function StatCard({ tone, children, onClick }: { tone?: Tone; children: ReactNode; onClick?: (e: MouseEvent) => void }) {
  const cls = ['stat-card', tone && `stat-card-${tone}`, onClick && 'drill-target', 'px-1.5 py-2.5 flex flex-col justify-center gap-1'].filter(Boolean).join(' ');
  return <div className={cls} onClick={onClick}>{children}</div>;
}
