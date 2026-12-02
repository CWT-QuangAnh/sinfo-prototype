import { useTranslation } from 'react-i18next';
import { useEmployees, useEmployeeDelete, Employee } from '@/api/master/employees';
import { Column } from '@/components/common/DataTable';
import MasterCrudPage from './MasterCrudPage';
import EmployeeFormModal from '@/components/master/EmployeeFormModal';

export default function EmployeesPage() {
  const { t } = useTranslation();

  const columns: Column<Employee>[] = [
    { key: 'code', label: t('common.label.code'), width: '120px' },
    { key: 'fullName', label: t('common.label.full_name') },
    { key: 'position', label: t('common.label.position') },
    { key: 'department', label: t('common.label.department') },
    {
      key: 'status',
      label: t('common.label.status'),
      width: '120px',
      render: (r) => t(`common.status.${r.status.toLowerCase()}`),
    },
  ];

  return (
    <MasterCrudPage<Employee>
      titleKey="master.employees"
      columns={columns}
      useList={useEmployees}
      useDelete={useEmployeeDelete}
      renderModal={({ editing, open, onClose }) => (
        <EmployeeFormModal open={open} employee={editing} onClose={onClose} />
      )}
    />
  );
}
