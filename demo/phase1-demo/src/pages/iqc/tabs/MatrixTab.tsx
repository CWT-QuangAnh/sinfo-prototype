import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DimensionBlock, CavitySample } from '@/api/iqc/types';
import { isNumericBlock, isPairBlock, evaluateSample } from '@/api/iqc/pair';
import { formatLimits, formatSpecRange } from '@/components/common/specRange';
import { ValueVerdict } from '@/components/common/specVerdict';

const GLYPH: Record<string, string> = { OK: '○', WARN: '△', NG: '✕' };
const COLOR: Record<string, string> = {
  OK: 'var(--success)', WARN: 'var(--warn)', NG: 'var(--danger)',
};

/** Cell colour: NG red, sát-NG orange, OK left plain. */
const VALUE_COLOR: Record<ValueVerdict, string | undefined> = {
  OK: undefined, WARN: 'var(--warn)', NG: 'var(--danger)',
};

/** A sample identity present in at least one dimension. In LOTNO mode a sheet stacks several lots
 *  in col A, so the lot is part of the row identity — two lots that happen to reuse a sample seq
 *  must stay separate rows. */
type Ident = { cavityNo: number; measureSeq: number; lotNo: string | null };

/** Row-identity key. Includes the per-sample lot so stacked LOTNO lots never collapse together. */
const keyOf = (c: { cavityNo: number; measureSeq: number; lotNo: string | null }): string =>
  `${c.cavityNo}#${c.measureSeq}#${c.lotNo ?? ''}`;

function fmt(c: CavitySample | undefined): string {
  if (!c) return '—';
  if (c.value != null) return String(c.value);
  return c.valueText ?? '—';
}

export default function MatrixTab({
  blocks,
  lotMode,
  lotNo,
  onOpenSpc,
}: {
  blocks: DimensionBlock[];
  /** Grouping axis: CAV groups by cavity (`#NN`); LOTNO is a single-lot page (all cavityNo=0) → the
   *  frozen column shows the lot number under a "Lot NO" axis, never a meaningless "#0". */
  lotMode?: 'CAV' | 'LOTNO' | null;
  lotNo?: string | null;
  /** Open the SPC popup for a dimension. Wired to columns that are chartable — numeric positions and
   *  min/max-pair positions (e.g. "15.35/15.36", charted per-side via the SPC Min/Max toggle). A
   *  visual pass/fail "OK" position has no distribution to chart, so it shows no trigger. */
  onOpenSpc?: (block: DimensionBlock) => void;
}) {
  const { t } = useTranslation();
  const isLot = lotMode === 'LOTNO';
  const axisLabel = isLot ? 'Lot NO' : 'Cav';

  // Frozen-column group label: the sample's OWN lot in LOTNO mode (falling back to the lot's
  // aggregate label when a row carries none, e.g. pre-column rows), the cavity in CAV mode.
  const groupKeyOf = (id: Ident): string =>
    isLot ? (id.lotNo ?? lotNo ?? '—') : `#${id.cavityNo}`;

  // Matrix pages = position-set groups carried on each block (page 1 = main + same-position
  // continuation sheets; new-position sheets get their own page). One table per page; rows are NEVER
  // merged across pages because (cav, seq) is independent per sheet.
  const pageNos = useMemo(() => {
    const s = new Set<number>();
    blocks.forEach((b) => s.add(b.page ?? 1));
    return Array.from(s).sort((a, b) => a - b);
  }, [blocks]);
  const [active, setActive] = useState<number>(1);
  const page = pageNos.includes(active) ? active : (pageNos[0] ?? 1);

  const cols = useMemo(() => blocks.filter((b) => (b.page ?? 1) === page), [blocks, page]);

  // Ordered unique (cav, seq, lot) identities for THIS page only, sorted cav then seq (running seq
  // keeps stacked lots contiguous, so the frozen column's rowspan groups stay intact).
  const idents = useMemo<Ident[]>(() => {
    const seen = new Set<string>();
    const out: Ident[] = [];
    cols.forEach((b) =>
      b.cavities.forEach((c) => {
        const k = keyOf(c);
        if (!seen.has(k)) { seen.add(k); out.push({ cavityNo: c.cavityNo, measureSeq: c.measureSeq, lotNo: c.lotNo }); }
      }),
    );
    return out.sort((a, b) => a.cavityNo - b.cavityNo || a.measureSeq - b.measureSeq);
  }, [cols]);

  // Per-(visible)-dimension lookup keyed by row identity.
  const lookups = useMemo(
    () => cols.map((b) => {
      const m = new Map<string, CavitySample>();
      b.cavities.forEach((c) => m.set(keyOf(c), c));
      return m;
    }),
    [cols],
  );

  // rowspan bookkeeping for the frozen group column (cavity in CAV mode, lot in LOTNO mode).
  const groupFirst = new Map<string, number>();
  const groupCount = new Map<string, number>();
  idents.forEach((id, i) => {
    const g = groupKeyOf(id);
    if (!groupFirst.has(g)) groupFirst.set(g, i);
    groupCount.set(g, (groupCount.get(g) ?? 0) + 1);
  });
  const distinctGroups = groupCount.size;

  return (
    <section className="panel overflow-hidden">
      <div
        className="px-4 py-3 flex items-center justify-between flex-wrap gap-3"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold" style={{ color: 'var(--accent-2)' }}>
            {t('iqc.phieu.matrix.title')}
          </span>
          <span className="text-xs ml-1" style={{ color: 'var(--muted)' }}>
            {idents.length} {t('iqc.phieu.matrix.samples')} · {distinctGroups} {axisLabel} ·{' '}
            {cols.length} {t('iqc.phieu.matrix.positions')} ·{' '}
            {t('iqc.phieu.matrix.page_count', { n: pageNos.length })}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs" style={{ color: 'var(--muted-2)' }}>
            {t('iqc.phieu.matrix.group_by')}
          </span>
          <span
            className="numeric"
            style={{
              fontSize: 12, fontWeight: 700, color: 'var(--accent)',
              background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)',
              padding: '4px 12px', borderRadius: 999,
            }}
          >
            {axisLabel} ({distinctGroups})
          </span>
        </div>
      </div>

      {pageNos.length > 1 && (
        <div
          className="px-4 py-2 flex items-center gap-2 flex-wrap"
          style={{ borderBottom: '1px solid var(--border)' }}
          data-testid="iqc-matrix-pages"
        >
          {pageNos.map((p) => (
            <button
              key={p}
              className={`tab ${page === p ? 'active' : ''}`}
              style={{ padding: '6px 14px', fontSize: 13 }}
              onClick={() => setActive(p)}
            >
              {t('iqc.phieu.matrix.page')} {p}{' '}
              <span style={{ opacity: 0.55 }}>
                ({blocks.filter((b) => (b.page ?? 1) === p).length})
              </span>
            </button>
          ))}
        </div>
      )}

      <div style={{ overflow: 'auto', maxHeight: 620 }}>
        <table className="detail matrix" data-testid="iqc-matrix-table">
          <thead>
            <tr>
              <th className="frz frz1">{axisLabel}</th>
              <th className="frz frz2 num">{t('iqc.phieu.matrix.sample')}</th>
              {cols.map((b) => {
                // A column is chartable if it holds a numeric sample OR is a min/max pair position
                // ("15.35/15.36"), which SPC charts per-side via the Min/Max toggle. Visual pass/fail
                // positions (all value_text, e.g. "OK") have no distribution → no SPC trigger.
                const chartable = isNumericBlock(b) || isPairBlock(b);
                // "Tiêu chuẩn đo" for this position: the structured "nominal ±tol" range, falling back
                // to the report's raw notation for dims without a parsed numeric nominal — prefixed with
                // the drawing value ("8.568 -0.03/-0.15") for negative-allowance callouts, whose nominal
                // is stored null (ck_drawing_tolerance) and survives only in nominalRaw.
                // A limits-only callout ("0.097~0.113": nominal null, no tolerance cell) shows its window.
                // null/absent for visual/attribute positions → the line is simply omitted.
                const spec = formatSpecRange(b.nominal, b.toleranceMin, b.toleranceMax)
                  ?? (b.toleranceRaw && b.nominalRaw ? `${b.nominalRaw} ${b.toleranceRaw}` : b.toleranceRaw)
                  ?? formatLimits(b.toleranceMin, b.toleranceMax);
                return (
                  <th key={b.drawingDimId} className="num">
                    <span className="inline-flex items-center gap-1" style={{ justifyContent: 'flex-end' }}>
                      KT{b.dimensionCode}
                      {chartable && onOpenSpc && (
                        <button
                          type="button"
                          className="iqc-spc-trigger"
                          onClick={() => onOpenSpc(b)}
                          aria-label={t('iqc.phieu.matrix.view_spc')}
                          title={t('iqc.phieu.matrix.view_spc')}
                          data-testid={`iqc-spc-trigger-${b.dimensionCode}`}
                          style={{
                            color: 'var(--accent)', cursor: 'pointer', lineHeight: 0,
                            background: 'none', border: 'none', padding: 2,
                          }}
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
                            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                            strokeLinejoin="round">
                            <path d="M7 17 17 7M9 7h8v8" />
                          </svg>
                        </button>
                      )}
                    </span>
                    <div
                      style={{
                        fontWeight: 400, textTransform: 'none', letterSpacing: 0,
                        color: 'var(--muted-2)',
                      }}
                    >
                      {b.dimensionName ?? b.unit ?? ''}
                    </div>
                    {spec && (
                      <div
                        className="numeric"
                        style={{
                          fontWeight: 400, textTransform: 'none', letterSpacing: 0,
                          color: 'var(--muted)', fontSize: 11,
                        }}
                      >
                        {spec}
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {idents.map((id, i) => {
              const g = groupKeyOf(id);
              const isFirst = groupFirst.get(g) === i;
              return (
                <tr key={keyOf(id)}>
                  {isFirst && (
                    <td
                      className="frz frz1 numeric"
                      rowSpan={groupCount.get(g)}
                      style={{ fontWeight: 700, color: 'var(--accent-2)', verticalAlign: 'middle' }}
                    >
                      {g}
                    </td>
                  )}
                  {/* Real sample number from the sheet (col B/D), e.g. 21–32 in a stacked LOTNO page —
                      not a re-indexed running count. Per-cavity seq in CAV mode. */}
                  <td className="frz frz2 num numeric" style={{ color: 'var(--muted)' }}>
                    {id.measureSeq}
                  </td>
                  {lookups.map((m, ci) => {
                    const b = cols[ci];
                    const c = m.get(keyOf(id));
                    // Judge each value against its own GHT/GHD (OK / sát NG / NG). A "min/max" cell is
                    // one point measured twice, so it is judged on BOTH readings — the worse one wins.
                    // Cells with no numeric reading (visual positions) keep the backend's coarse
                    // pass/fail as the only signal.
                    const v = c ? evaluateSample(c.value, c.valueText, b.toleranceMin, b.toleranceMax) : null;
                    const color = v
                      ? VALUE_COLOR[v]
                      : (c && c.isOk === false ? 'var(--danger)' : undefined);
                    return (
                      <td
                        key={b.drawingDimId}
                        className="num numeric"
                        style={color ? { color, fontWeight: 700 } : undefined}
                      >
                        {fmt(c)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
          {/* Đánh giá — pinned to the bottom of the scroll area (see .matrix tfoot CSS) so the
              verdict row stays visible without scrolling to the last measurement row. */}
          <tfoot>
            <tr>
              <td className="frz frz1" />
              <td
                className="frz frz2"
                style={{ fontWeight: 700, color: 'var(--muted)', fontSize: 11 }}
              >
                {t('iqc.phieu.matrix.verdict')}
              </td>
              {cols.map((b) => (
                <td
                  key={b.drawingDimId}
                  className="num"
                  style={{ color: b.verdict ? COLOR[b.verdict] : 'var(--muted)', fontWeight: 700 }}
                >
                  {b.verdict ? GLYPH[b.verdict] : '—'}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
