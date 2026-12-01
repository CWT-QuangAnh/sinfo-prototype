import { useTranslation } from 'react-i18next';
import { useCategories, useCategoryDelete, Category } from '@/api/master/categories';
import { Column } from '@/components/common/DataTable';
import MasterCrudPage from './MasterCrudPage';
import CategoryFormModal from '@/components/master/CategoryFormModal';

export default function CategoriesPage() {
  const { t } = useTranslation();

  const columns: Column<Category>[] = [
    { key: 'code', label: t('common.label.code'), width: '120px' },
    { key: 'nameVi', label: t('common.label.name_vi') },
    { key: 'nameJa', label: t('common.label.name_ja') },
    {
      key: 'status',
      label: t('common.label.status'),
      width: '120px',
      render: (r) => t(`common.status.${r.status.toLowerCase()}`),
    },
  ];

  return (
    <MasterCrudPage<Category>
      titleKey="master.categories"
      columns={columns}
      useList={useCategories}
      useDelete={useCategoryDelete}
      renderModal={({ editing, open, onClose }) => (
        <CategoryFormModal open={open} category={editing} onClose={onClose} />
      )}
    />
  );
}
