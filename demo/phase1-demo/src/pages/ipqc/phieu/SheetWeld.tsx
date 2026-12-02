import { useTranslation } from 'react-i18next';
import { IpqcItem } from '@/api/ipqc/types';
import { decimals, isOutOfSpec, stdWindow, verdictBadge } from './sheetUtils';

interface Props {
  items: IpqcItem[];
  /** Number of reading columns (10 for WELD dim 1; narrower dims padded to this with —) */
  reads: number;
  selectedOrdinal: number | null;
  onSelectDim: (item: IpqcItem) => void;
}

/**
 * Sheet layout for WELD machine (Máy khò dây).
 * Dimension-per-row, mirroring the PIN layout: one row per weld dimension, with its readings spread
 * across <reads> columns (padded with — beyond each dim's actual count). Each row is clickable → SPC
 * panel. No "Dụng cụ" column — WELD sheets carry no tool field.
 * No RNG — readings come from the DTO item.readings.
 */
export default function SheetWeld({ items, reads, selectedOrdinal, onSelectDim }: Props) {
  const { t } = useTranslation();

  /* Column headers: numbered rcol badges */
  const colHeaders: JSX.Element[] = [];
  for (let i = 0; i < reads; i++) {
    colHeaders.push(
      <th key={i}>
        <span className="rcol">{i + 1}</span>
      </th>,
    );
  }

  return (
    <div className="overflow-auto">
      <table className="sheet">
        <thead>
          <tr>
            <th style={{ minWidth: 240 }}>{t('ipqc.phieu.col_item_short')}</th>
            <th style={{ minWidth: 150 }}>{t('ipqc.phieu.col_spec')}</th>
            <th style={{ minWidth: 90 }}>{t('ipqc.phieu.col_verdict')}</th>
            {colHeaders}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const isSel = selectedOrdinal === item.ordinal;
            const badge = verdictBadge(item.verdict);

            const cells: JSX.Element[] = [];
            for (let i = 0; i < reads; i++) {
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
                    {v.toFixed(decimals(item.nominal))}
                  </td>,
                );
              }
            }

            return (
              <tr
                key={item.id}
                className={`dim-row${isSel ? ' sel' : ''}`}
                data-itemidx={item.ordinal}
                title={t('ipqc.phieu.tooltip_chart')}
                onClick={() => onSelectDim(item)}
              >
                <td className="lbl">
                  {item.name}{' '}
                  <span className="chip chip-cyan" style={{ marginLeft: 6, fontSize: 10 }}>
                    ↗ {item.unit ?? 'mm'}
                  </span>
                </td>
                <td className="std">{stdWindow(item)}</td>
                <td className={badge.cls}>{badge.glyph}</td>
                {cells}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
