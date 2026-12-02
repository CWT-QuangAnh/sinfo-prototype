import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/auth';
import { useDefectTypes, useDefectTypeDelete, DefectType } from '@/api/master/defect-types';
import { DataTable, Column } from '@/components/common/DataTable';
import { Pagination } from '@/components/common/Pagination';
import DefectTypeFormModal from '@/components/master/DefectTypeFormModal';
import ConfirmDialog from '@/components/common/ConfirmDialog';

const CAUSE_GROUPS = ['DESIGN', 'PRODUCTION', 'SUPPLIER'] as const;

export default function DefectTypesPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const [causeGroup, setCauseGroup] = useState('');
  const { data, isLoading } = useDefectTypes(page, 20, q, causeGroup || undefined);
  const deleteMut = useDefectTypeDelete();
  const [editing, setEditing] = useState<DefectType | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DefectType | null>(null);

  const canEdit = useAuthStore((s) => s.hasRole('ADMIN'));

  const columns: Column<DefectType>[] = [
    { key: 'code', label: t('common.label.code'), width: '120px' },
    { key: 'nameVi', label: t('common.label.name_vi') },
    { key: 'nameJa', label: t('common.label.name_ja') },
    {
      key: 'causeGroup',
      label: t('common.label.cause_group'),
      width: '140px',
      render: (r) => t(`common.cause_group.${r.causeGroup.toLowerCase()}`),
    },
    {
      key: 'status',
      label: t('common.label.status'),
      width: '120px',
      render: (r) => t(`common.status.${r.status.toLowerCase()}`),
    },
  ];

  const handleEdit = (d: DefectType) => {
    setEditing(d);
    setModalOpen(true);
  };
  const handleCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };
  const handleDelete = (d: DefectType) => setPendingDelete(d);

  return (
    <div>
      <div className="flex justify-between mb-4">
        <h1 className="text-2xl font-bold">{t('master.defect_types')}</h1>
        {canEdit && (
          <button onClick={handleCreate} className="bg-blue-600 text-white px-4 py-2 rounded">
            + {t('common.button.create')}
          </button>
        )}
      </div>
      <div className="mb-4 flex gap-2">
        <input
          type="text"
          placeholder={t('common.button.search')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
          className="border rounded px-3 py-2 w-72"
        />
        <select
          value={causeGroup}
          onChange={(e) => {
            setCauseGroup(e.target.value);
            setPage(0);
          }}
          className="border rounded px-3 py-2"
        >
          <option value="">{t('common.label.cause_group')}</option>
          {CAUSE_GROUPS.map((g) => (
            <option key={g} value={g}>
              {t(`common.cause_group.${g.toLowerCase()}`)}
            </option>
          ))}
        </select>
      </div>
      <DataTable
        columns={columns}
        data={data?.items ?? []}
        loading={isLoading}
        onEdit={canEdit ? handleEdit : undefined}
        onDelete={canEdit ? handleDelete : undefined}
        canEdit={canEdit}
      />
      {data && (
        <Pagination
          meta={data.meta}
          onPrev={() => setPage((p) => Math.max(0, p - 1))}
          onNext={() => setPage((p) => p + 1)}
        />
      )}
      <DefectTypeFormModal
        key={editing?.id ?? 'new'}
        open={modalOpen}
        defectType={editing}
        onClose={() => setModalOpen(false)}
      />
      {pendingDelete && (
        <ConfirmDialog
          idPrefix="del-row"
          variant="light"
          title={t('common.confirm.deleteTitle')}
          body={t('common.confirm.delete', { code: pendingDelete.code })}
          cancelLabel={t('common.button.cancel')}
          confirmLabel={t('common.button.delete')}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            deleteMut.mutate(pendingDelete.id);
            setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}
