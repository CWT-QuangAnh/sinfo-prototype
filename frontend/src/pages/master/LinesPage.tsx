import { useTranslation } from 'react-i18next';
import { useLines, useLineDelete, Line } from '@/api/master/lines';
import { Column } from '@/components/common/DataTable';
import MasterCrudPage from './MasterCrudPage';
import LineFormModal from '@/components/master/LineFormModal';

export default function LinesPage() {
  const { t } = useTranslation();

  const columns: Column<Line>[] = [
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
    <MasterCrudPage<Line>
      titleKey="master.lines"
      columns={columns}
      useList={useLines}
      useDelete={useLineDelete}
      renderModal={({ editing, open, onClose }) => (
        <LineFormModal open={open} line={editing} onClose={onClose} />
      )}
    />
  );
}
