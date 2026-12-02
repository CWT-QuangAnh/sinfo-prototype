import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useIqcComponents, useIqcComponentDelete, IqcComponent } from '@/api/master/iqc-components';
import { useSupplierOptions } from '@/api/master/suppliers';
import { ApiErrorObject } from '@/api/envelope';
import { DetailPager } from '@/components/common/DetailPager';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import IqcComponentSettingsModal from './IqcComponentSettingsModal';

const PAGE_SIZE = 20;

export default function IqcComponentsSection() {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const [qInput, setQInput] = useState('');
  const q = useDebouncedValue(qInput, 300); // don't hit the API on every keystroke
  const [ncc, setNcc] = useState('all');
  const supplierId = ncc === 'all' ? undefined : Number(ncc);
  const { data } = useIqcComponents(page, PAGE_SIZE, q, supplierId);
  const del = useIqcComponentDelete();
  const suppliers = useSupplierOptions();
  const supById = useMemo(() => {
    const m = new Map<number, string>();
    suppliers.data?.forEach((s) => m.set(s.id, s.code));
    return m;
  }, [suppliers.data]);

  const nccOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('settings.iqcComponents.allNcc') },
      ...[...(suppliers.data ?? [])]
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((s) => ({ value: String(s.id), label: s.code })),
    ],
    [suppliers.data, t],
  );

  const [editing, setEditing] = useState<IqcComponent | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<IqcComponent | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openCreate = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (p: IqcComponent) => { setEditing(p); setModalOpen(true); };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleteError(null);
    try {
      await del.mutateAsync(pendingDelete.id);
      setPendingDelete(null);
    } catch (e) {
      setDeleteError(e instanceof ApiErrorObject ? e.message : 'Error');
    }
  };
  const closeDelete = () => { setDeleteError(null); setPendingDelete(null); };

  const supplierLabel = (ids: number[]) =>
    ids.map((id) => supById.get(id) ?? id).join(', ') || '—';

  return (
    <section id="iqc-components" className="panel p-6">
      <div className="flex items-center justify-between mb-3">
        <div className="section-title" style={{ marginBottom: 0 }}>{t('settings.iqcComponents.section')}</div>
        <button className="btn btn-ghost" id="add-iqc-component" onClick={openCreate}>
          {t('settings.iqcComponents.add')}
        </button>
      </div>

      <div className="flex gap-3 mb-4">
        <div style={{ width: 220 }}>
          <SearchableSelect
            id="iqc-component-ncc-filter"
            options={nccOptions}
            value={ncc}
            onChange={(v) => { setNcc(v); setPage(0); }}
            searchPlaceholder={t('settings.iqcComponents.supplierFilter')}
            ariaLabel={t('settings.iqcComponents.fields.suppliers')}
          />
        </div>
        <input
          className="input"
          style={{ maxWidth: 280 }}
          placeholder={t('settings.iqcComponents.searchPlaceholder')}
          value={qInput}
          onChange={(e) => { setQInput(e.target.value); setPage(0); }}
        />
      </div>

      <table className="w-full text-sm" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
        <thead>
          <tr style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)', fontSize: 10.5, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            <th className="text-left py-2 font-semibold" style={{ width: 170 }}>{t('settings.iqcComponents.fields.code')}</th>
            <th className="text-left font-semibold">{t('settings.iqcComponents.fields.name')}</th>
            <th className="text-left font-semibold">{t('settings.iqcComponents.fields.suppliers')}</th>
            <th className="text-right font-semibold" style={{ width: 120 }} />
          </tr>
        </thead>
        <tbody id="iqc-components-tbody">
          {(data?.items ?? []).map((p) => (
            <tr key={p.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
              <td className="py-2 numeric font-semibold">{p.code}</td>
              <td>{p.name ?? '—'}</td>
              <td>{supplierLabel(p.supplierIds)}</td>
              <td className="text-right">
                <button className="btn-link" style={{ fontSize: 12, marginRight: 14 }} onClick={() => openEdit(p)}>
                  {t('common.button.edit')}
                </button>
                <button className="btn-link" style={{ color: 'var(--danger)', fontSize: 12 }} onClick={() => setPendingDelete(p)}>
                  {t('common.button.delete')}
                </button>
              </td>
            </tr>
          ))}
          {data && data.items.length === 0 && (
            <tr><td colSpan={4} className="py-6 text-center help">
              {t(q !== '' || ncc !== 'all'
                ? 'settings.iqcComponents.noResults'
                : 'settings.iqcComponents.empty')}
            </td></tr>
          )}
        </tbody>
      </table>

      {data && (
        <DetailPager
          meta={data.meta}
          onPrev={() => setPage((p) => Math.max(0, p - 1))}
          onNext={() => setPage((p) => p + 1)}
        />
      )}

      {modalOpen && (
        <IqcComponentSettingsModal
          key={editing?.id ?? 'new'}
          entry={editing}
          onClose={() => setModalOpen(false)}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          idPrefix="del-iqc-component"
          title={t('common.confirm.deleteTitle')}
          body={t('common.confirm.delete', { code: pendingDelete.code })}
          cancelLabel={t('common.button.cancel')}
          confirmLabel={t('common.button.delete')}
          loading={del.isPending}
          error={deleteError}
          onCancel={closeDelete}
          onConfirm={confirmDelete}
        />
      )}
    </section>
  );
}
