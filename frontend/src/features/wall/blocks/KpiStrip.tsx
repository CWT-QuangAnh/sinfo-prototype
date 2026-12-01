import type { ReactNode } from 'react';
import { GlowNumber, StatCard } from './primitives';
import type { Tone } from './primitives';

export interface KpiCard {
  label: ReactNode;
  /** Usually the raw count; a ReactNode lets a card render a composite (e.g. IQC's "done / plan" fraction). */
  value: ReactNode;
  tone?: Tone;
  /** Column width as a grid fr weight (default 1). Widen a card carrying a long value (the "20/169"
   *  plan fraction) by narrowing ones whose count is reliably 1–2 digits (△ / NG). */
  weight?: number;
  /** When set, the card drills into the list its count came from, instead of the tile's overview. */
  onClick?: () => void;
  /** Blink the number, same as the mold tile's HẾT HẠN count — reserved for a count that demands
   *  action right now (NG > 0). A card that always blinks stops being a signal. */
  pulse?: boolean;
}

/**
 * "done / plan" value for a KẾ HOẠCH card: the caller's numerator over the month's plan, on ONE line
 * so the card reads as the fraction it is. OQC passes OK + NG + Chờ KT; IQC passes lots actually
 * received to date ("Ngày thực tế nhận"), which is its own count, not that sum. Both
 * numbers share one size — the arrived count stays muted so the two halves of the fraction still read
 * apart. Fitting "46/169" across needs the widened column the `weight` prop buys (see PLAN_WEIGHT).
 * Shared by IQC and OQC so both plan cards render identically (a tile that grows its own copy is how
 * the wall drifts apart).
 *
 * Chờ KT belongs in the OQC numerator: it is what has turned up but has no verdict yet, so leaving it out
 * made the card contradict the cards beside it (20/169 next to OK 20 + Chờ KT 26). △ deliberately does
 * NOT: it is a count of warn DIMENSIONS summed over lots, not of units, and a warn lot is still an OK
 * lot — adding it would double-count the very rows OK already carries.
 */
const PLAN_FONT_SIZE = '1.875rem';

export function planProgressValue(done: number, plan: number): ReactNode {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'baseline',
        justifyContent: 'center',
        lineHeight: 1,
        fontSize: PLAN_FONT_SIZE,
      }}
    >
      <span style={{ color: 'var(--muted)' }}>{done}/</span>
      <span>{plan}</span>
    </span>
  );
}

/** Column weights for the IQC/OQC 5-card strip: the plan card buys its "20/169" width from △ and NG,
 *  whose values are single digits in practice. Exported so both tiles stay identical. */
export const PLAN_WEIGHT = 1.45;
export const NARROW_WEIGHT = 0.78;

/** Card number size in px. 44 spends the horizontal slack the wall's TV viewing distance wants; the
 *  ceiling is width, not height — a digit is ~0.6em, so 3 digits need 79px and the OK/CHỜ KT card has
 *  84px. A NARROW_WEIGHT card only has ~63px, so a value that outgrows its column steps down rather
 *  than spilling over the card border (same intent as the gauge readout's detailFontSize). */
function kpiFontSize(value: ReactNode, weight: number): number {
  const digits = typeof value === 'number' || typeof value === 'string' ? String(value).length : 0;
  return weight < 1 && digits >= 3 ? 30 : 44;
}

/**
 * The wall's KPI card row (OK / CHỜ KT / △ / NG …). Extracted from LotCardBlock so IQC, OQC and
 * IPQC render one identical card — a tile that grows its own copy is how the wall drifts apart.
 * Column count is passed in because the tiles are different widths: IQC/OQC are 4/12 of the wall
 * and carry 5 cards, IPQC is 3/12 and carries 3.
 */
export default function KpiStrip({ kpis, className = '' }: { kpis: KpiCard[]; className?: string }) {
  return (
    <div
      className={`grid gap-1.5 ${className}`}
      style={{ gridTemplateColumns: kpis.map((k) => `minmax(0, ${k.weight ?? 1}fr)`).join(' ') }}
    >
      {kpis.map((kpi, i) => (
        <StatCard
          key={i}
          tone={kpi.tone}
          // Stop the click from bubbling to BlockFrame's whole-tile onActivate (→ the vertical's
          // overview); a drillable card must land on ITS filtered list, not the unfiltered overview.
          onClick={kpi.onClick && ((e) => {
            e.stopPropagation();
            kpi.onClick?.();
          })}
        >
          <div
            className="text-[12px] uppercase text-center"
            style={{ color: 'var(--muted)', letterSpacing: '0.02em' }}
          >
            {kpi.label}
          </div>
          {/* lineHeight 1: the line box is sized by THIS div's font, not its content, so the inherited
              1.5 padded a 44px number out to a 66px row. That 22px of dead leading pushed the card past
              the header's fixed height and spilled it onto the lot cards below. Digits have no
              descenders, so a 1.0 line box crops nothing. */}
          <div
            className="text-center"
            style={{ fontSize: kpiFontSize(kpi.value, kpi.weight ?? 1), lineHeight: 1 }}
          >
            {/* The plan card's composite value sizes itself (PLAN_FONT_SIZE); a plain count inherits. */}
            <GlowNumber tone={kpi.tone} value={kpi.value} className={`font-bold${kpi.pulse ? ' pulse' : ''}`} />
          </div>
        </StatCard>
      ))}
    </div>
  );
}
