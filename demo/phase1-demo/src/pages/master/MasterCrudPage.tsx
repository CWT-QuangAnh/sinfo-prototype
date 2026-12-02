import { Fragment, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/auth';
import { DataTable, Column } from '@/components/common/DataTable';
import { Pagination } from '@/components/common/Pagination';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import type { Page } from '@/types/api';

/**
 * Generic master reference-data CRUD page. Every <Entity>Page repeated the same shell: page/search
 * state, the ADMIN-only `canEdit` gate, edit/create/delete handlers, the header + create button, the
 * search box, <DataTable>, <Pagination>, and a `key={editing?.id ?? 'new'}`-remounted form modal.
 * Only the list/delete hooks, columns, title key, and the modal differ — those come in as props.
 *
 * DefectTypesPage is intentionally NOT migrated: it has an extra server-side `causeGroup` filter
 * (part of both the list cache key and the request params) with its own toolbar layout, which this
 * generic deliberately does not model.
 */
interface MasterCrudPageProps<T extends { id: number; code: string }> {
  /** i18n key for the page heading. */
  titleKey: string;
  columns: Column<T>[];
  useList: (page: number, size: number, q: string) => { data?: Page<T>; isLoading: boolean };
  useDelete: () => { mutate: (id: number) => void };
  renderModal: (args: { editing: T | null; open: boolean; onClose: () => void }) => ReactNode;
  pageSize?: number;
}

export default function MasterCrudPage<T extends { id: number; code: string }>({
  titleKey,
  columns,
  useList,
  useDelete,
  renderModal,
  pageSize = 20,
}: MasterCrudPageProps<T>) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const { data, isLoading } = useList(page, pageSize, q);
  const deleteMut = useDelete();
  const [editing, setEditing] = useState<T | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<T | null>(null);

  const canEdit = useAuthStore((s) => s.hasRole('ADMIN'));

  const handleEdit = (row: T) => {
    setEditing(row);
    setModalOpen(true);
  };
  const handleCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };
  const handleDelete = (row: T) => setPendingDelete(row);

  return (
    <div>
      <div className="flex justify-between mb-4">
        <h1 className="text-2xl font-bold">{t(titleKey)}</h1>
        {canEdit && (
          <button onClick={handleCreate} className="bg-blue-600 text-white px-4 py-2 rounded">
            + {t('common.button.create')}
          </button>
        )}
      </div>
      <input
        type="text"
        placeholder={t('common.button.search')}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(0);
        }}
        className="mb-4 border rounded px-3 py-2 w-72"
      />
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
      {/* Keyed Fragment remounts the modal between rows / create, resetting the form — same effect as
          the former key={editing?.id ?? 'new'} that sat directly on each <Entity>FormModal. */}
      <Fragment key={editing?.id ?? 'new'}>
        {renderModal({ editing, open: modalOpen, onClose: () => setModalOpen(false) })}
      </Fragment>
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
