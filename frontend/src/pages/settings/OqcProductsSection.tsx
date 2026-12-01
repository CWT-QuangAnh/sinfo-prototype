import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOqcProducts, useOqcProductDelete, OqcProduct } from '@/api/master/oqc-products';
import { useCustomerOptions } from '@/api/master/customers';
import { ApiErrorObject } from '@/api/envelope';
import { DetailPager } from '@/components/common/DetailPager';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import OqcProductSettingsModal from './OqcProductSettingsModal';

const PAGE_SIZE = 20;

export default function OqcProductsSection() {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const { data } = useOqcProducts(page, PAGE_SIZE, q);
  const del = useOqcProductDelete();
  const customers = useCustomerOptions();
  const custById = useMemo(() => {
    const m = new Map<number, string>();
    customers.data?.forEach((c) => m.set(c.id, c.code));
    return m;
  }, [customers.data]);

  const [editing, setEditing] = useState<OqcProduct | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<OqcProduct | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openCreate = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (p: OqcProduct) => { setEditing(p); setModalOpen(true); };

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

  return (
    <section id="oqc-products" className="panel p-6">
      <div className="flex items-center justify-between mb-3">
        <div className="section-title" style={{ marginBottom: 0 }}>{t('settings.oqcProducts.section')}</div>
        <button className="btn btn-ghost" id="add-oqc-product" onClick={openCreate}>
          {t('settings.oqcProducts.add')}
        </button>
      </div>

      <input
        className="input mb-4"
        style={{ maxWidth: 280 }}
        placeholder={t('settings.oqcProducts.searchPlaceholder')}
        value={q}
        onChange={(e) => { setQ(e.target.value); setPage(0); }}
      />

      <table className="w-full text-sm" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
        <thead>
          <tr style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)', fontSize: 10.5, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            <th className="text-left py-2 font-semibold">{t('settings.oqcProducts.fields.componentName')}</th>
            <th className="text-left font-semibold" style={{ width: 150 }}>{t('settings.oqcProducts.fields.componentCode')}</th>
            <th className="text-left font-semibold" style={{ width: 150 }}>{t('settings.oqcProducts.fields.customerPartCode')}</th>
            <th className="text-left font-semibold" style={{ width: 100 }}>{t('settings.oqcProducts.fields.model')}</th>
            <th className="text-left font-semibold" style={{ width: 130 }}>{t('settings.oqcProducts.fields.customer')}</th>
            <th className="text-right font-semibold" style={{ width: 120 }} />
          </tr>
        </thead>
        <tbody id="oqc-products-tbody">
          {(data?.items ?? []).map((p) => (
            <tr key={p.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
              <td className="py-2">{p.componentName ?? '—'}</td>
              <td className="numeric font-semibold">{p.componentCode ?? '—'}</td>
              <td className="numeric">{p.customerPartCode ?? '—'}</td>
              <td style={{ color: 'var(--muted)' }}>{p.model ?? '—'}</td>
              <td>{custById.get(p.customerId) ?? p.customerId}</td>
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
            <tr><td colSpan={6} className="py-6 text-center help">{t('settings.oqcProducts.empty')}</td></tr>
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
        <OqcProductSettingsModal
          key={editing?.id ?? 'new'}
          product={editing}
          onClose={() => setModalOpen(false)}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          idPrefix="del-oqc-product"
          title={t('common.confirm.deleteTitle')}
          body={t('common.confirm.delete', { code: pendingDelete.componentCode ?? pendingDelete.customerPartCode ?? '' })}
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
