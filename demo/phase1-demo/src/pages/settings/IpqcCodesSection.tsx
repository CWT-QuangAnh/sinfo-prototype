import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useIpqcCodes,
  useIpqcCodeDelete,
  IpqcCode,
  IPQC_MACHINES,
} from '@/api/master/ipqc-codes';
import { ApiErrorObject } from '@/api/envelope';
import { DetailPager } from '@/components/common/DetailPager';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { machineName } from './ipqcMachineName';
import IpqcCodeSettingsModal from './IpqcCodeSettingsModal';

const PAGE_SIZE = 20;

export default function IpqcCodesSection() {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const [qInput, setQInput] = useState('');
  const q = useDebouncedValue(qInput, 300); // don't hit the API on every keystroke
  const [machine, setMachine] = useState('all');
  const machineParam = machine === 'all' ? undefined : machine;
  const { data } = useIpqcCodes(page, PAGE_SIZE, q, machineParam);
  const del = useIpqcCodeDelete();

  const machineOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('settings.ipqcCodes.allMachines') },
      ...IPQC_MACHINES.map((m) => ({ value: m, label: machineName(m) })),
    ],
    [t],
  );

  const [editing, setEditing] = useState<IpqcCode | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<IpqcCode | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openCreate = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (p: IpqcCode) => { setEditing(p); setModalOpen(true); };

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
    <section id="ipqc-codes" className="panel p-6">
      <div className="flex items-center justify-between mb-3">
        <div className="section-title" style={{ marginBottom: 0 }}>{t('settings.ipqcCodes.section')}</div>
        <button className="btn btn-ghost" id="add-ipqc-code" onClick={openCreate}>
          {t('settings.ipqcCodes.add')}
        </button>
      </div>

      <div className="flex gap-3 mb-4">
        <div style={{ width: 220 }}>
          <SearchableSelect
            id="ipqc-code-machine-filter"
            options={machineOptions}
            value={machine}
            onChange={(v) => { setMachine(v); setPage(0); }}
            searchPlaceholder={t('settings.ipqcCodes.machineFilter')}
            ariaLabel={t('settings.ipqcCodes.fields.machine')}
          />
        </div>
        <input
          className="input"
          style={{ maxWidth: 280 }}
          placeholder={t('settings.ipqcCodes.searchPlaceholder')}
          value={qInput}
          onChange={(e) => { setQInput(e.target.value); setPage(0); }}
        />
      </div>

      <table className="w-full text-sm" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
        <thead>
          <tr style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)', fontSize: 10.5, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            <th className="text-left py-2 font-semibold" style={{ width: 170 }}>{t('settings.ipqcCodes.fields.code')}</th>
            <th className="text-left font-semibold">{t('settings.ipqcCodes.fields.name')}</th>
            <th className="text-left font-semibold">{t('settings.ipqcCodes.fields.model')}</th>
            <th className="text-left font-semibold">{t('settings.ipqcCodes.fields.bobin')}</th>
            <th className="text-left font-semibold" style={{ width: 160, whiteSpace: 'nowrap' }}>{t('settings.ipqcCodes.fields.machine')}</th>
            <th className="text-right font-semibold" style={{ width: 120 }} />
          </tr>
        </thead>
        <tbody id="ipqc-codes-tbody">
          {(data?.items ?? []).map((p) => (
            <tr key={p.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
              <td className="py-2 numeric font-semibold">{p.code}</td>
              <td>{p.name ?? '—'}</td>
              <td>{p.model ?? '—'}</td>
              <td className="numeric">{p.bobin ?? '—'}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{machineName(p.machine)}</td>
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
            <tr><td colSpan={6} className="py-6 text-center help">
              {t(q !== '' || machine !== 'all'
                ? 'settings.ipqcCodes.noResults'
                : 'settings.ipqcCodes.empty')}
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
        <IpqcCodeSettingsModal
          key={editing?.id ?? 'new'}
          entry={editing}
          onClose={() => setModalOpen(false)}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          idPrefix="del-ipqc-code"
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
