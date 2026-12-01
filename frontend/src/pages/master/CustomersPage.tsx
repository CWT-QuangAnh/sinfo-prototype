import { useTranslation } from 'react-i18next';
import { useCustomers, useCustomerDelete, Customer } from '@/api/master/customers';
import { Column } from '@/components/common/DataTable';
import MasterCrudPage from './MasterCrudPage';
import CustomerFormModal from '@/components/master/CustomerFormModal';

export default function CustomersPage() {
  const { t } = useTranslation();

  const columns: Column<Customer>[] = [
    { key: 'code', label: t('common.label.code'), width: '120px' },
    { key: 'nameVi', label: t('common.label.name_vi') },
    { key: 'nameJa', label: t('common.label.name_ja') },
    { key: 'country', label: t('common.label.country'), width: '80px' },
    {
      key: 'status',
      label: t('common.label.status'),
      width: '120px',
      render: (r) => t(`common.status.${r.status.toLowerCase()}`),
    },
  ];

  return (
    <MasterCrudPage<Customer>
      titleKey="master.customers"
      columns={columns}
      useList={useCustomers}
      useDelete={useCustomerDelete}
      renderModal={({ editing, open, onClose }) => (
        <CustomerFormModal open={open} customer={editing} onClose={onClose} />
      )}
    />
  );
}
