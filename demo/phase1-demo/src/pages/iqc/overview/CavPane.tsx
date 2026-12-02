import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCavDiscrepancy, useSaveCavNote, CavDiscrepancyRow } from '@/api/iqc/cav';
import { useAuthStore } from '@/store/auth';
import { MonthPicker } from '@/components/common/MonthPicker';
import { buildMonthOptions } from './months';
import CavCoverageBar from './CavCoverageBar';

/** "#37 - #52" -> "V37~V52" (the mold-screen cavity notation); '' when it isn't a clean range. */
function rangeToV(cavRange: string): string {
  const v = cavRange.replace(/#\s*(\d+)\s*-\s*#\s*(\d+)/, 'V$1~V$2');
  return v !== cavRange ? v : '';
}

/**
 * Fill the viewport: the chrome above the table body (topnav + page header + panel header) is
 * ~227px; the rest leaves a small bottom gap. Adapts to any viewport height via 100vh.
 */
const CAV_TABLE_MAX_HEIGHT = 'calc(100vh - 250px)';

/** Tổng CAV cell, formatted like the Mold (tuổi thọ khuôn) screen: "8 (V9~V16)". */
function formatTotalCav(totalCav: number, cavRange: string): string {
  const v = rangeToV(cavRange);
  return v ? `${totalCav} (${v})` : String(totalCav);
}

/**
 * Cav pane — "Mã thiếu CAV" (mockup detail-iqc.html Tab 3). Lists, per inspection event (lot) within
 * a month, the mold-defined cavities not measured in that lot. A month picker scopes the list; each row
 * carries its ngày đo (inspection_date) and lô. Uses the shared `table.detail` list style (sticky
 * header, row dividers, hover); Tổng CAV is shown mold-style "N (V..~V..)".
 *
 * Month is controlled by the parent when `month`/`onMonthChange` are passed (the overview shares one
 * URL-backed month across the List/Checklist/Cav tabs, so the tab-bar Cav count and this pane stay on
 * the same month); rendered standalone (e.g. tests) it falls back to local state (current month).
 */
type Props = {
  month?: string;
  onMonthChange?: (m: string) => void;
};

export default function CavPane({ month: monthProp, onMonthChange }: Props) {
  const { t } = useTranslation();
  const monthOptions = useMemo(() => buildMonthOptions(), []);
  const [localMonth, setLocalMonth] = useState(monthOptions[0].value); // default = current month
  const month = monthProp ?? localMonth;
  const setMonth = onMonthChange ?? setLocalMonth;
  const [search, setSearch] = useState('');
  const canEditNote = useAuthStore((s) => s.can('note.edit'));
  const saveNote = useSaveCavNote(month);
  const { data, isLoading } = useCavDiscrepancy(month);

  const rows = useMemo(() => {
    const all = data?.rows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (r) =>
        r.drawingCode.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        (r.supplierCode?.toLowerCase().includes(q) ?? false),
    );
  }, [data, search]);

  return (
    <section data-testid="iqc-pane-cav">
      <div className="panel overflow-hidden">
        <div
          className="px-4 py-3 flex items-center justify-between flex-wrap gap-3"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <h2 className="font-bold text-base" style={{ color: 'var(--accent-2)' }}>
            {t('iqc.overview.cav.title')}
          </h2>
          <div className="flex items-center gap-3">
            <MonthPicker
              value={month}
              onChange={setMonth}
              currentValue={monthOptions[0].value}
              clearable={false}
              ariaLabel={t('iqc.overview.cav.filter.month')}
            />
            <input
              type="text"
              className="input w-56"
              data-testid="cav-search"
              placeholder={t('iqc.overview.cav.search')}
              aria-label={t('iqc.overview.cav.search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {isLoading ? null : rows.length === 0 ? (
          <div className="text-sm text-center py-8" style={{ color: 'var(--muted)' }}>
            {t('iqc.overview.cav.empty')}
          </div>
        ) : (
          <div style={{ maxHeight: CAV_TABLE_MAX_HEIGHT, overflow: 'auto' }}>
            <table className="detail" data-testid="cav-table">
              <thead>
                <tr>
                  <th className="num">{t('iqc.stt')}</th>
                  <th>{t('iqc.overview.cav.col.inspectionDate')}</th>
                  <th>{t('iqc.overview.cav.col.component')}</th>
                  <th>{t('iqc.overview.cav.col.ncc')}</th>
                  <th className="num">{t('iqc.overview.cav.col.total')}</th>
                  <th>
                    {t('iqc.overview.cav.col.missing')}
                    <span className="cav-cov-legend">
                      <i className="lg-miss">{t('iqc.overview.cav.legend.missing')}</i>
                      <i className="lg-done">{t('iqc.overview.cav.legend.measured')}</i>
                    </span>
                  </th>
                  <th className="num">{t('iqc.overview.cav.col.measured')}</th>
                  <th>{t('iqc.overview.cav.col.note')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <CavRow
                    key={r.iqcLotId}
                    row={r}
                    index={i}
                    canEdit={canEditNote}
                    onSaveNote={(note) => saveNote.mutate({ iqcLotId: r.iqcLotId, note })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function CavRow({
  row,
  index,
  canEdit,
  onSaveNote,
}: {
  row: CavDiscrepancyRow;
  index: number;
  canEdit: boolean;
  onSaveNote: (note: string) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(row.note ?? '');
  const saved = row.note ?? '';
  return (
    <tr>
      <td className="num numeric" style={{ color: 'var(--muted)' }}>
        {index + 1}
      </td>
      <td className="numeric" style={{ color: 'var(--muted)' }}>
        {row.inspectionDate}
      </td>
      <td>
        <div className="numeric" style={{ color: 'var(--accent)', fontWeight: 600 }}>
          {row.drawingCode}
        </div>
        <div style={{ color: 'var(--muted)', fontSize: 11, marginTop: 2 }}>{row.partName}</div>
      </td>
      <td>{row.supplierCode ?? row.supplierName ?? '—'}</td>
      <td className="num numeric">{formatTotalCav(row.totalCav, row.cavRange)}</td>
      <td>
        <div className="cav-cov-cell">
          <span className="cav-cov-count" data-testid="cav-cov-count">
            {row.missingCavs.length}
          </span>
          <CavCoverageBar
            totalCav={row.totalCav}
            cavRange={row.cavRange}
            missingCavs={row.missingCavs}
          />
        </div>
      </td>
      <td className="num numeric">{row.measuredCount}/{row.totalCav}</td>
      <td>
        {canEdit ? (
          <input
            type="text"
            className="input w-full"
            data-testid="cav-note-input"
            maxLength={2000}
            placeholder={t('iqc.overview.cav.note.placeholder')}
            aria-label={t('iqc.overview.cav.col.note')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft.trim() !== saved) onSaveNote(draft);
            }}
          />
        ) : (
          <span style={{ color: saved ? undefined : 'var(--muted)' }}>{saved || '—'}</span>
        )}
      </td>
    </tr>
  );
}
