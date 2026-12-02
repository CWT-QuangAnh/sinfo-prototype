import { useTranslation } from 'react-i18next';
import { useComponents, useComponentDelete, Component } from '@/api/master/components';
import { Column } from '@/components/common/DataTable';
import MasterCrudPage from './MasterCrudPage';
import ComponentFormModal from '@/components/master/ComponentFormModal';

export default function ComponentsPage() {
  const { t } = useTranslation();

  const columns: Column<Component>[] = [
    { key: 'code', label: t('common.label.code'), width: '140px' },
    { key: 'nameVi', label: t('common.label.name_vi') },
    { key: 'drawingNo', label: t('common.label.drawing_no'), width: '120px' },
    { key: 'supplierCode', label: t('common.label.supplier'), width: '120px' },
    { key: 'categoryCode', label: t('common.label.category'), width: '120px' },
    {
      key: 'status',
      label: t('common.label.status'),
      width: '120px',
      render: (r) => t(`common.status.${r.status.toLowerCase()}`),
    },
  ];

  return (
    <MasterCrudPage<Component>
      titleKey="master.components"
      columns={columns}
      useList={useComponents}
      useDelete={useComponentDelete}
      renderModal={({ editing, open, onClose }) => (
        <ComponentFormModal open={open} component={editing} onClose={onClose} />
      )}
    />
  );
}
