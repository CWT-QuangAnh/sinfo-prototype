import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCustomers, useCustomerDelete, Customer } from '@/api/master/customers';
import { ApiErrorObject } from '@/api/envelope';
import { DetailPager } from '@/components/common/DetailPager';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import CustomerSettingsModal from './CustomerSettingsModal';

const PAGE_SIZE = 20;

export default function CustomersSection() {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const { data } = useCustomers(page, PAGE_SIZE, q);
  const del = useCustomerDelete();

  const [editing, setEditing] = useState<Customer | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Customer | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openCreate = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (c: Customer) => { setEditing(c); setModalOpen(true); };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleteError(null);
    try {
      await del.mutateAsync(pendingDelete.id);
      setPendingDelete(null);
    } catch (e) {
      // Keep the dialog open and show the localized 422 "in use" message rather than failing silently.
      setDeleteError(e instanceof ApiErrorObject ? e.message : 'Error');
    }
  };
  const closeDelete = () => { setDeleteError(null); setPendingDelete(null); };

  return (
    <section id="customers" className="panel p-6">
      <div className="flex items-center justify-between mb-3">
        <div className="section-title" style={{ marginBottom: 0 }}>{t('settings.customers.section')}</div>
        <button className="btn btn-ghost" id="add-customer" onClick={openCreate}>
          {t('settings.customers.add')}
        </button>
      </div>

      <input
        className="input mb-4"
        style={{ maxWidth: 280 }}
        placeholder={t('settings.customers.searchPlaceholder')}
        value={q}
        onChange={(e) => { setQ(e.target.value); setPage(0); }}
      />

      <table className="w-full text-sm" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
        <thead>
          <tr style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)', fontSize: 10.5, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            <th className="text-left py-2 font-semibold" style={{ width: 130 }}>{t('settings.customers.fields.code')}</th>
            <th className="text-left font-semibold">{t('settings.customers.fields.name')}</th>
            <th className="text-left font-semibold">{t('settings.customers.fields.nameOther')}</th>
            <th className="text-left font-semibold" style={{ width: 110 }}>{t('common.label.status')}</th>
            <th className="text-right font-semibold" style={{ width: 120 }} />
          </tr>
        </thead>
        <tbody id="customers-tbody">
          {(data?.items ?? []).map((c) => (
            <tr key={c.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
              <td className="py-2 numeric font-semibold">{c.code}</td>
              <td>{c.nameVi}</td>
              <td style={{ color: 'var(--muted)' }}>{c.nameJa ?? '—'}</td>
              <td style={{ color: c.status === 'ACTIVE' ? 'var(--success)' : 'var(--muted)' }}>
                {t(`common.status.${c.status.toLowerCase()}`)}
              </td>
              <td className="text-right">
                <button className="btn-link" style={{ fontSize: 12, marginRight: 14 }} onClick={() => openEdit(c)}>
                  {t('common.button.edit')}
                </button>
                <button className="btn-link" style={{ color: 'var(--danger)', fontSize: 12 }} onClick={() => setPendingDelete(c)}>
                  {t('common.button.delete')}
                </button>
              </td>
            </tr>
          ))}
          {data && data.items.length === 0 && (
            <tr><td colSpan={5} className="py-6 text-center help">{t('settings.customers.empty')}</td></tr>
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
        <CustomerSettingsModal
          key={editing?.id ?? 'new'}
          customer={editing}
          onClose={() => setModalOpen(false)}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          idPrefix="del-customer"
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
