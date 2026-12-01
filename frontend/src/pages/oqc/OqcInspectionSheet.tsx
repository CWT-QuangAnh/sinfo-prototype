import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { OqcInspectionItem, OqcSample, OqcVerdict } from '@/api/oqc/types';

const COLOR: Record<OqcVerdict, string> = {
  OK: 'var(--success)',
  WARN: 'var(--warn)',
  NG: 'var(--danger)',
};
const SAMPLE_COLS = [1, 2, 3, 4, 5];

/** A CHECK item's per-sample text → verdict (backend leaves isOk=null for text samples). */
function classifyText(s: string | null): OqcVerdict | null {
  if (!s) return null;
  const v = s.trim().toUpperCase();
  if (v === 'OK' || v === '○' || v === 'PASS') return 'OK';
  if (v === '△' || v === '▲' || v === '∆' || v === 'WARN') return 'WARN';
  if (v === 'NG' || v === '✕' || v === '×' || v === 'X' || v === 'FAIL') return 'NG';
  return null;
}

/** Display text + color for one sample cell. The inspector's per-sample glyph (○/△/✕ → verdict) is the
 *  authoritative source of color and wins when present (so △ shows yellow even if the value is inside
 *  tolerance); otherwise numeric → value colored by tolerance isOk, text → classified. */
function sampleCell(s: OqcSample | undefined): { text: string; color: string | undefined } {
  if (!s) return { text: '—', color: 'var(--muted-2)' };
  if (s.value != null) {
    const color = s.verdict
      ? COLOR[s.verdict]
      : s.isOk === true
        ? 'var(--success)'
        : s.isOk === false
          ? 'var(--danger)'
          : undefined;
    return { text: String(s.value), color };
  }
  if (s.valueText != null) {
    const v = s.verdict ?? classifyText(s.valueText);
    return { text: s.valueText, color: v ? COLOR[v] : undefined };
  }
  return { text: '—', color: 'var(--muted-2)' };
}

type Run = { first: boolean; span: number };

/** Rowspan runs for the Nhóm column: consecutive items sharing a non-null groupName. */
function groupRuns(items: OqcInspectionItem[]): Run[] {
  const runs: Run[] = items.map(() => ({ first: false, span: 0 }));
  for (let i = 0; i < items.length; i++) {
    const g = items[i].groupName;
    if (!g) continue; // ungrouped → em-dash, no run
    if (i > 0 && items[i - 1].groupName === g) continue; // inside a run → no cell
    let span = 1;
    while (i + span < items.length && items[i + span].groupName === g) span++;
    runs[i] = { first: true, span };
  }
  return runs;
}

export default function OqcInspectionSheet({
  items,
  componentId,
  lotId,
}: {
  items: OqcInspectionItem[];
  /** The lot's component — enables the ↗ SPC deep-link on DIM items. Null ⇒ ↗ stays a visual marker. */
  componentId?: number | null;
  /** This lot's id — carried into the SPC deep-link as `spcLot` so the SPC pane can offer a back link
   *  to this phiếu (otherwise SPC has no way back to the originating phiếu). */
  lotId?: number | null;
}) {
  const { t } = useTranslation();
  const runs = groupRuns(items);

  return (
    <section className="panel overflow-hidden">
      <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
        <span className="font-bold" style={{ color: 'var(--accent-2)' }}>
          {t('oqc.phieu.sheet.title')}
        </span>
      </div>
      <div style={{ overflow: 'auto', maxHeight: 680 }}>
        <table className="detail" data-testid="oqc-inspection-table">
          <thead>
            <tr>
              <th className="center">{t('oqc.phieu.sheet.no')}</th>
              <th className="center">{t('oqc.phieu.sheet.group')}</th>
              <th>{t('oqc.phieu.sheet.item')}</th>
              <th>{t('oqc.phieu.sheet.spec')}</th>
              <th>{t('oqc.phieu.sheet.method')}</th>
              {SAMPLE_COLS.map((n) => (
                <th key={n} className="num">
                  {t('oqc.phieu.sheet.sample', { n })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const run = runs[i];
              const isDim = it.itemType === 'DIM' && it.drawingDimId != null;
              const bySeq = new Map(it.samples.map((sm) => [sm.measureSeq, sm]));
              return (
                <tr key={`${it.seq}-${i}`}>
                  <td className="center numeric" style={{ color: 'var(--muted)' }}>
                    {it.seq}
                  </td>
                  {it.groupName == null ? (
                    <td className="center" style={{ color: 'var(--muted-2)' }}>
                      —
                    </td>
                  ) : run.first ? (
                    <td
                      className="center"
                      rowSpan={run.span}
                      style={{
                        background: 'rgba(15,22,38,0.5)',
                        fontWeight: 700,
                        color: 'var(--accent-2)',
                        verticalAlign: 'middle',
                      }}
                    >
                      {it.groupName}
                    </td>
                  ) : null}
                  <td>
                    {it.itemName}
                    {isDim &&
                      (componentId != null ? (
                        <Link
                          className="ml-1"
                          style={{ color: 'var(--accent)' }}
                          title={t('oqc.phieu.sheet.spc_hint')}
                          to={{
                            pathname: '/oqc',
                            search: `?${lotId != null ? `spcLot=${lotId}&` : ''}spcComponent=${componentId}&spcDim=${it.drawingDimId}`,
                            hash: '#spc',
                          }}
                        >
                          ↗
                        </Link>
                      ) : (
                        <span className="ml-1" style={{ color: 'var(--accent)' }} title={t('oqc.phieu.sheet.spc_hint')}>
                          ↗
                        </span>
                      ))}
                  </td>
                  <td className="numeric" style={{ color: isDim ? 'var(--accent-2)' : 'var(--muted)' }}>
                    {it.specRaw ?? '—'}
                  </td>
                  <td style={{ color: 'var(--muted)' }}>{it.method ?? '—'}</td>
                  {SAMPLE_COLS.map((n) => {
                    const cell = sampleCell(bySeq.get(n));
                    return (
                      <td
                        key={n}
                        className="num numeric"
                        style={cell.color ? { color: cell.color } : undefined}
                      >
                        {cell.text}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
