import { useMemo, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { DimensionBlock, IqcDefect } from '@/api/iqc/types';
import { isNumericBlock, isPairBlock } from '@/api/iqc/pair';

const DASH = '—';

/** Row-identity of a matrix column: a position number is only unique WITHIN a matrix page. */
const blockKey = (dimensionCode: string, page: number): string => `${page}#${dimensionCode}`;

/**
 * The "Hiện Tượng / Mã lỗi" log, computed backend-side from the measured values against the drawing
 * tolerance (DefectLogBuilder) — one row per (vị trí, mã lỗi), so every row is reproducible from the
 * matrix above it. Codes carry the breached side: 201/202 = NG dưới/trên giới hạn (✕),
 * 211/212 = sát giới hạn dưới/trên (△). Empty `defects` → honest all-clear state.
 */
export default function LogTab({
  defects,
  positionCount,
  blocks = [],
  onOpenSpc,
}: {
  defects: IqcDefect[];
  positionCount: number;
  /** Matrix columns, used to resolve a defect's vị trí back to the dimension it belongs to. */
  blocks?: DimensionBlock[];
  /** Open the SPC screen for the dimension that is failing on this row. Only wired where the
   *  dimension is chartable — a visual pass/fail position has no distribution to chart. */
  onOpenSpc?: (block: DimensionBlock) => void;
}) {
  const { t } = useTranslation();

  // Vị trí + trang → matrix column. The defect log carries the position as text only, so the block
  // is what turns a log row into an SPC target (dimensionCode + the lot/component params).
  const blockByPosition = useMemo(() => {
    const m = new Map<string, DimensionBlock>();
    blocks.forEach((b) => m.set(blockKey(b.dimensionCode, b.page ?? 1), b));
    return m;
  }, [blocks]);

  /** The chartable column behind a defect row, or null when the row can't lead anywhere. */
  const spcTargetOf = (d: IqcDefect): DimensionBlock | null => {
    if (!onOpenSpc || d.position == null) return null;
    const b = blockByPosition.get(blockKey(d.position, d.sheetPage));
    if (!b) return null;
    return isNumericBlock(b) || isPairBlock(b) ? b : null;
  };

  // Only surface the "Trang" (matrix page) column when defects actually span more than one page —
  // a single-page report would just repeat "Tr.1" on every row (G11).
  const showPage = defects.some((d) => d.sheetPage > 1);

  if (defects.length === 0) {
    return (
      <section className="panel p-8 text-center" style={{ color: 'var(--muted)' }}>
        <div className="text-lg" style={{ color: 'var(--success)' }}>
          ○ {t('iqc.phieu.log.empty_title')}
        </div>
        <div className="text-xs mt-1">{t('iqc.phieu.log.empty_hint', { n: positionCount })}</div>
      </section>
    );
  }

  return (
    <section className="panel overflow-hidden">
      <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
        <span className="font-bold" style={{ color: 'var(--accent-2)' }}>
          {t('iqc.phieu.log.title')}
        </span>
        <span className="text-xs ml-2" style={{ color: 'var(--muted)' }}>
          {t('iqc.phieu.log.subtitle')}
        </span>
      </div>
      <table className="detail" data-testid="iqc-log-table">
        <thead>
          <tr>
            {showPage && <th className="num">{t('iqc.phieu.log.page')}</th>}
            <th className="num">{t('iqc.phieu.log.position')}</th>
            <th>{t('iqc.phieu.log.spec')}</th>
            <th>{t('iqc.phieu.log.phenomenon')}</th>
            <th className="num">{t('iqc.phieu.log.code')}</th>
            <th>{t('iqc.phieu.log.range')}</th>
            <th className="num">{t('iqc.phieu.log.count')}</th>
          </tr>
        </thead>
        <tbody>
          {defects.map((d) => {
            // 201/202 = ngoài dung sai (✕, danger); 211/212 = sát giới hạn (△, warn)
            const color = d.code === 201 || d.code === 202 ? 'var(--danger)' : 'var(--warn)';
            // Whole row opens the SPC chart of the failing dimension — the row IS the affordance
            // (mirrors the ↗ trigger on the matrix header), so no nested button inside the cells.
            const target = spcTargetOf(d);
            const open = target ? () => onOpenSpc?.(target) : undefined;
            return (
              <tr
                key={d.ordinal}
                {...(open && {
                  role: 'button',
                  tabIndex: 0,
                  onClick: open,
                  onKeyDown: (e: KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      open();
                    }
                  },
                  title: t('iqc.phieu.matrix.view_spc'),
                  'data-testid': `iqc-log-spc-${d.position}`,
                  style: { cursor: 'pointer' },
                })}
              >
                {showPage && (
                  <td className="num numeric" style={{ color: 'var(--muted)' }}>
                    {t('iqc.phieu.log.page_short', { n: d.sheetPage })}
                  </td>
                )}
                <td className="num numeric">
                  <span className="inline-flex items-center gap-1">
                    {d.position ?? DASH}
                    {target && (
                      <svg
                        aria-hidden="true"
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M7 17 17 7M9 7h8v8" />
                      </svg>
                    )}
                  </span>
                </td>
                <td className="numeric">{d.specRaw ?? DASH}</td>
                <td style={{ color }}>{d.phenomenon ?? DASH}</td>
                <td className="num numeric" style={{ color, fontWeight: 700 }}>
                  {d.code ?? DASH}
                </td>
                <td>{d.scope ?? DASH}</td>
                <td className="num numeric">{d.count ?? DASH}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div
        className="px-4 py-2 text-xs"
        style={{ borderTop: '1px solid var(--border)', color: 'var(--muted)' }}
      >
        {t('iqc.phieu.log.legend')}
      </div>
    </section>
  );
}
