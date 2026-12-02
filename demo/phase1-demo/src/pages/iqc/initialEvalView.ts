import type { EvalItem } from '@/api/iqc/initialEval';

/**
 * View-model helpers for the initial-eval detail screen. Pure functions, kept out of the component
 * so the verdict/limit/summary/filter logic is unit-testable independent of React.
 *
 * The QC verdict symbols are the factory's: ○ = OK, △ = WARN ("cận NG"), ✕/× = NG — matching the
 * backend's ReadingValidator. The overall verdict comes back as the words OK/NG/WARN instead, so the
 * mapper accepts both forms.
 */
export type VerdictKind = 'ok' | 'warn' | 'ng' | 'none';

/** Map a raw QC symbol OR an OK/NG/WARN word to a verdict kind. Blank/unknown → 'none'. */
export function verdictKind(symbol: string | null | undefined): VerdictKind {
  if (!symbol) return 'none';
  const s = symbol.trim();
  const up = s.toUpperCase();
  if (s === '○' || s === '◯' || up === 'O' || up === 'OK') return 'ok';
  if (s === '△' || s === '▲' || up === 'WARN') return 'warn';
  if (s === '✕' || s === '×' || s === '✖' || up === 'X' || up === 'NG') return 'ng';
  return 'none';
}

/** Parse a numeric limit; null for blank/non-numeric (text specs like "R0.2", "外观", "MAX"). */
export function parseLimit(raw: string | null | undefined): number | null {
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * True only when the limits are numeric AND the sample falls outside [lower, upper]. Text specs
 * (null limits) never flag — we have no numeric threshold for them, so the per-value red highlight
 * stays off and the row's verdict chip carries the judgment instead.
 */
export function isOutOfLimit(
  value: number | null,
  lower: number | null,
  upper: number | null,
): boolean {
  if (value == null) return false;
  if (lower != null && value < lower) return true;
  if (upper != null && value > upper) return true;
  return false;
}

/** Worst verdict across an item's cavities (ng beats warn beats ok). No cavities → 'ok'. */
export function itemVerdict(item: EvalItem): VerdictKind {
  let worst: VerdictKind = 'ok';
  for (const c of item.cavities) {
    const k = verdictKind(c.verdictSymbol);
    if (k === 'ng') return 'ng';
    if (k === 'warn') worst = 'warn';
  }
  return worst;
}

export interface EvalSummary {
  /** Số vị trí đo — one per measurement item. */
  positions: number;
  /** Số CAV đo — distinct cavity labels measured across all items. */
  cavities: number;
  ok: number;
  warn: number;
  ng: number;
}

/** Roll the items up into the header counts: positions, distinct cavities, and a verdict tally. */
export function summarize(items: EvalItem[]): EvalSummary {
  const cavSet = new Set<string>();
  let ok = 0;
  let warn = 0;
  let ng = 0;
  for (const it of items) {
    for (const c of it.cavities) {
      if (c.cavityLabel) cavSet.add(c.cavityLabel);
    }
    const v = itemVerdict(it);
    if (v === 'ng') ng += 1;
    else if (v === 'warn') warn += 1;
    else ok += 1;
  }
  return { positions: items.length, cavities: cavSet.size, ok, warn, ng };
}

/**
 * Filter predicate for the quick "find a measurement position" toolbar. `onlyIssues` keeps just
 * warn/ng items; `query` matches the No or the spec text (case-insensitive). Empty query passes.
 */
export function matchItem(item: EvalItem, query: string, onlyIssues: boolean): boolean {
  if (onlyIssues) {
    const v = itemVerdict(item);
    if (v !== 'warn' && v !== 'ng') return false;
  }
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const no = item.no != null ? String(item.no) : '';
  const spec = (item.specNominal ?? '').toLowerCase();
  return no.includes(q) || spec.includes(q);
}
