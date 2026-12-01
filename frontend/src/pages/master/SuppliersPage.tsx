import { useTranslation } from 'react-i18next';
import { useSuppliers, useSupplierDelete, Supplier } from '@/api/master/suppliers';
import { Column } from '@/components/common/DataTable';
import MasterCrudPage from './MasterCrudPage';
import SupplierFormModal from '@/components/master/SupplierFormModal';

export default function SuppliersPage() {
  const { t } = useTranslation();

  const columns: Column<Supplier>[] = [
    { key: 'code', label: t('common.label.code'), width: '120px' },
    { key: 'nameVi', label: t('common.label.name_vi') },
    { key: 'contactName', label: t('common.label.contact_name') },
    { key: 'contactEmail', label: t('common.label.contact_email') },
    {
      key: 'status',
      label: t('common.label.status'),
      width: '120px',
      render: (r) => t(`common.status.${r.status.toLowerCase()}`),
    },
  ];

  return (
    <MasterCrudPage<Supplier>
      titleKey="master.suppliers"
      columns={columns}
      useList={useSuppliers}
      useDelete={useSupplierDelete}
      renderModal={({ editing, open, onClose }) => (
        <SupplierFormModal open={open} supplier={editing} onClose={onClose} />
      )}
    />
  );
}
