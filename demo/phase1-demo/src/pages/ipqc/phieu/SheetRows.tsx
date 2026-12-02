import { useTranslation } from 'react-i18next';
import { IpqcItem } from '@/api/ipqc/types';
import { decimals, isOutOfSpec, verdictBadge } from './sheetUtils';

interface Props {
  items: IpqcItem[];
  reads: number;
  /** Ordinal of currently-selected dim row (item.ordinal), or null */
  selectedOrdinal: number | null;
  onSelectDim: (item: IpqcItem) => void;
}

function fmtVal(v: number, nominal: number | null): string {
  return v.toFixed(decimals(nominal));
}

/**
 * Sheet layout for JAM / COIL / ASSY / TAPE machines.
 * Columns: STT | Hạng mục | Tiêu chuẩn | Dụng cụ | <reads> reading cols.
 * check rows: ○ pass mark in every cell.
 * dim rows: numeric reading cells, out-of-spec → danger colour; clickable → SPC panel.
 * No RNG — all readings/verdicts come from the DTO `item.readings`.
 */
export default function SheetRows({ items, reads, selectedOrdinal, onSelectDim }: Props) {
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
            <th style={{ width: 42 }}>{t('ipqc.phieu.col_stt')}</th>
            <th style={{ minWidth: 240 }}>{t('ipqc.phieu.col_item')}</th>
            <th style={{ minWidth: 150 }}>{t('ipqc.phieu.col_spec')}</th>
            <th style={{ minWidth: 120 }}>{t('ipqc.phieu.col_tool')}</th>
            <th style={{ minWidth: 90 }}>{t('ipqc.phieu.col_verdict')}</th>
            {colHeaders}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            if (item.type === 'check') {
              const cells: JSX.Element[] = [];
              for (let i = 0; i < reads; i++) {
                cells.push(
                  <td key={i} className="ok">
                    ○
                  </td>,
                );
              }
              const checkBadge = verdictBadge(item.verdict);
              return (
                <tr key={item.id}>
                  <td className="center numeric">{item.stt ?? ''}</td>
                  <td className="lbl">{item.name}</td>
                  <td className="std">{item.stdText ?? '—'}</td>
                  <td className="std">{item.tool ?? '—'}</td>
                  <td className={checkBadge.cls}>{checkBadge.glyph}</td>
                  {cells}
                </tr>
              );
            }

            /* dim row */
            const isSel = selectedOrdinal === item.ordinal;
            const stdLabel =
              item.stdText ??
              (item.lsl != null && item.usl != null && item.unit
                ? `${item.lsl} ~ ${item.usl} ${item.unit}`
                : '—');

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
                  <td
                    key={i}
                    className={bad ? 'ng' : 'val'}
                  >
                    {fmtVal(v, item.nominal)}
                  </td>,
                );
              }
            }

            const dimBadge = verdictBadge(item.verdict);
            return (
              <tr
                key={item.id}
                className={`dim-row${isSel ? ' sel' : ''}`}
                data-itemidx={item.ordinal}
                title={t('ipqc.phieu.tooltip_chart')}
                onClick={() => onSelectDim(item)}
              >
                <td className="center numeric">{item.stt ?? ''}</td>
                <td className="lbl">
                  {item.name}{' '}
                  <span
                    className="chip chip-cyan"
                    style={{ marginLeft: 6, fontSize: 10 }}
                  >
                    ↗ {item.unit ?? ''}
                  </span>
                </td>
                <td className="std">{stdLabel}</td>
                <td className="std">{item.tool ?? '—'}</td>
                <td className={dimBadge.cls}>{dimBadge.glyph}</td>
                {cells}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
