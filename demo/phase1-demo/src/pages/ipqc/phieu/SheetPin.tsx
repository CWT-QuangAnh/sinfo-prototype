import { useTranslation } from 'react-i18next';
import { IpqcItem } from '@/api/ipqc/types';
import { isOutOfSpec, stdWindow, verdictBadge } from './sheetUtils';

interface Props {
  items: IpqcItem[];
  /** Number of reading columns (10 for PIN depth; angle padded to same) */
  reads: number;
  selectedOrdinal: number | null;
  onSelectDim: (item: IpqcItem) => void;
}

/**
 * Sheet layout for PIN machine (Máy dập chân pin).
 * One row per measured dimension — real sheets carry up to 6 (độ sâu, chiều cao, góc, lực tuột,
 * độ lệch, bavia), and a dimension may be the one flagged Sát NG (△), so every item must render
 * or that verdict would be invisible. Each row pads its readings out to `reads` columns with —.
 * Rows are clickable → SPC panel. No RNG — readings come from DTO item.readings.
 */
export default function SheetPin({ items, reads, selectedOrdinal, onSelectDim }: Props) {
  const { t } = useTranslation();

  /* Column header badges */
  const colHeaders: JSX.Element[] = [];
  for (let i = 0; i < reads; i++) {
    colHeaders.push(
      <th key={i}>
        <span className="rcol">{i + 1}</span>
      </th>,
    );
  }

  function renderCells(item: IpqcItem, colCount: number, maxReadings?: number): JSX.Element[] {
    const limit = maxReadings ?? colCount;
    const cells: JSX.Element[] = [];
    for (let i = 0; i < colCount; i++) {
      if (i >= limit) {
        /* Pad with muted dash like the mockup */
        cells.push(
          <td key={i} className="val" style={{ color: 'var(--muted-2)' }}>
            —
          </td>,
        );
        continue;
      }
      const v = item.readings[i];
      if (v === undefined || v === null) {
        cells.push(
          <td key={i} className="val" style={{ color: 'var(--muted-2)' }}>
            —
          </td>,
        );
      } else {
        const bad = isOutOfSpec(v, item.lsl, item.usl);
        cells.push(
          <td key={i} className={bad ? 'ng' : 'val'}>
            {v.toFixed(3)}
          </td>,
        );
      }
    }
    return cells;
  }

  return (
    <div className="overflow-auto">
      <table className="sheet">
        <thead>
          <tr>
            <th style={{ minWidth: 200 }}>{t('ipqc.phieu.col_item_short')}</th>
            <th style={{ minWidth: 130 }}>{t('ipqc.phieu.col_spec')}</th>
            <th style={{ minWidth: 90 }}>{t('ipqc.phieu.col_verdict')}</th>
            {colHeaders}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const badge = verdictBadge(item.verdict);
            return (
              <tr
                key={item.ordinal}
                className={`dim-row${selectedOrdinal === item.ordinal ? ' sel' : ''}`}
                data-itemidx={item.ordinal}
                title={t('ipqc.phieu.tooltip_chart')}
                onClick={() => onSelectDim(item)}
              >
                <td className="lbl">
                  {item.name}{' '}
                  {/* ↗ marks the row as clickable → SPC. EVERY dim row opens a chart, so the chip must
                      render on every row (mirrors SheetRows/SheetWeld): hiding it on the unitless dims
                      read as "these kích thước have no chart". The unit is shown only when the spec
                      text actually carried one — a positional guess mislabelled "chiều cao" (mm) as °. */}
                  <span className="chip chip-cyan" style={{ marginLeft: 6, fontSize: 10 }}>
                    ↗ {item.unit ?? ''}
                  </span>
                </td>
                <td className="std">{stdWindow(item)}</td>
                <td className={badge.cls}>{badge.glyph}</td>
                {/* A dim may carry fewer readings than the sheet has columns (e.g. angle: 3 of 10) —
                    pad the remainder with — rather than assuming a fixed count per row. */}
                {renderCells(item, reads, item.readings.length)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
