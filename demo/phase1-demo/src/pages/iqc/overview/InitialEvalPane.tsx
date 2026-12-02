import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useInitialEvalList } from '@/api/iqc/initialEval';
import { useSupplierOptions } from '@/api/master/suppliers';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { Pagination } from '@/components/common/Pagination';

const PAGE_SIZE = 20;

/** dd/mm/yyyy from an ISO `YYYY-MM-DD` date; em-dash for a missing date. */
function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/**
 * "Đánh giá ban đầu" — searchable list of initial evaluation records.
 * URL-backed filters: ncc (supplier id), component (free text), page.
 * Not month-scoped — shows all records that match the filters.
 */
export default function InitialEvalPane() {
  const { t } = useTranslation();
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const ncc = sp.get('ncc') ?? 'all';
  const component = sp.get('component') ?? '';
  const page = Math.max(0, Number(sp.get('page') ?? 0) || 0);

  const { data: suppliers = [] } = useSupplierOptions();

  // Filter by exact supplier_id FK — avoids mismatches when master nameVi differs from Excel value.
  const supplierId = ncc === 'all' ? undefined : Number(ncc);

  // Merge-update the query string, preserving sibling keys AND the URL hash.
  // resetPage (default true) clears paging on any filter change; pagination passes false.
  // Using navigate() instead of setSearchParams() because setSearchParams drops the hash,
  // which would snap useHashTab back to the default "list" tab on every filter interaction.
  const update = (mut: (p: URLSearchParams) => void, resetPage = true) => {
    const next = new URLSearchParams(sp);
    mut(next);
    if (resetPage) next.delete('page');
    const search = next.toString();
    navigate({ search: search ? `?${search}` : '', hash: location.hash }, { replace: true });
  };

  const setParam = (key: string, value: string, def: string) => (p: URLSearchParams) => {
    if (value === def) p.delete(key);
    else p.set(key, value);
  };

  const goPage = (n: number) =>
    update((p) => (n <= 0 ? p.delete('page') : p.set('page', String(n))), false);

  const supplierOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('iqc.overview.initialEval.all') },
      ...[...suppliers]
        .sort((a, b) => a.nameVi.localeCompare(b.nameVi))
        .map((s) => ({ value: String(s.id), label: s.code })),
    ],
    [suppliers, t],
  );

  const { data, isLoading } = useInitialEvalList(supplierId, component, page, PAGE_SIZE);
  const rows = data?.items ?? [];
  const meta = data?.meta;

  const reset = () =>
    update((p) => {
      p.delete('ncc');
      p.delete('component');
    });

  return (
    <section data-testid="iqc-pane-eval">
      {/* Filter bar */}
      <div className="panel p-4 mb-6">
        <div
          className="grid gap-3 items-end"
          style={{ gridTemplateColumns: '260px 260px 110px' }}
        >
          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.initialEval.ncc')}
            </label>
            <SearchableSelect
              options={supplierOptions}
              value={ncc}
              onChange={(v) => update(setParam('ncc', v, 'all'))}
              searchPlaceholder={t('iqc.overview.initialEval.ncc')}
              ariaLabel={t('iqc.overview.initialEval.ncc')}
            />
          </div>

          <div>
            <label
              className="text-xs uppercase tracking-wider block mb-1"
              style={{ color: 'var(--muted)' }}
            >
              {t('iqc.overview.initialEval.component')}
            </label>
            <input
              className="input w-full"
              value={component}
              placeholder={t('iqc.overview.initialEval.search_component')}
              onChange={(e) => update(setParam('component', e.target.value, ''))}
            />
          </div>

          <button
            className="btn btn-ghost w-full justify-center"
            style={{ height: 38 }}
            onClick={reset}
          >
            {t('iqc.overview.initialEval.reset')}
          </button>
        </div>
      </div>

      {/* Table */}
      <section className="panel overflow-hidden">
        <div
          className="px-4 py-3 flex items-center justify-between flex-wrap gap-3"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <h2 className="font-bold text-base" style={{ color: 'var(--accent-2)' }}>
            {t('iqc.overview.tab.eval')}
          </h2>
        </div>
        <div style={{ maxHeight: 560, overflow: 'auto' }}>
          <table className="detail" data-testid="iqc-eval-table">
            <thead>
              <tr>
                <th>{t('iqc.overview.initialEval.col_ncc')}</th>
                <th>{t('iqc.overview.initialEval.col_component')}</th>
                <th>{t('iqc.overview.initialEval.col_part')}</th>
                <th>{t('iqc.overview.initialEval.col_rev')}</th>
                <th>{t('iqc.overview.initialEval.col_date')}</th>
                <th>{t('iqc.overview.initialEval.col_verdict')}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={6} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                    {t('common.label.loading')}
                  </td>
                </tr>
              )}
              {!isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="center" style={{ color: 'var(--muted)', padding: 28 }}>
                    {t('iqc.overview.initialEval.empty')}
                  </td>
                </tr>
              )}
              {!isLoading && rows.map((r) => (
                <tr
                  key={r.id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => navigate(`/iqc/danh-gia-ban-dau/${r.id}`)}
                >
                  <td>{r.supplierCode ?? r.supplierName ?? '—'}</td>
                  <td>
                    {/* Real link kept for keyboard nav + open-in-new-tab; the row onClick is the
                        mouse convenience. stopPropagation avoids a double navigate on link click. */}
                    <Link
                      to={`/iqc/danh-gia-ban-dau/${r.id}`}
                      className="numeric"
                      style={{ color: 'var(--accent)' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {r.drawingNo}
                    </Link>
                  </td>
                  <td>{r.partName ?? '—'}</td>
                  <td>{r.rev ?? '—'}</td>
                  <td className="numeric">{formatDate(r.inspectionDate)}</td>
                  <td>{r.overallVerdict ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {meta && meta.totalPages > 1 && (
          <div className="px-4 py-3" style={{ borderTop: '1px solid var(--border)' }}>
            <Pagination
              meta={meta}
              onPrev={() => goPage(page - 1)}
              onNext={() => goPage(page + 1)}
            />
          </div>
        )}
      </section>
    </section>
  );
}
