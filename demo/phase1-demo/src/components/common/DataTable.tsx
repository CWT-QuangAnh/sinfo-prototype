import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type Column<T> = {
  key: keyof T | string;
  label: string;
  render?: (row: T) => ReactNode;
  width?: string;
};

type Props<T extends { id: number }> = {
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  canEdit?: boolean;
};

export function DataTable<T extends { id: number }>({
  columns,
  data,
  loading,
  onEdit,
  onDelete,
  canEdit,
}: Props<T>) {
  const { t } = useTranslation();
  if (loading) return <div className="p-4">{t('common.label.loading')}</div>;
  if (data.length === 0) return <div className="p-4">{t('common.label.empty')}</div>;

  return (
    <table className="w-full border-collapse bg-white">
      <thead className="bg-slate-100">
        <tr>
          {columns.map((c) => (
            <th
              key={c.key.toString()}
              className="text-left p-3 border-b"
              style={{ width: c.width }}
            >
              {c.label}
            </th>
          ))}
          {canEdit && (
            <th className="p-3 border-b w-32">{t('common.label.actions')}</th>
          )}
        </tr>
      </thead>
      <tbody>
        {data.map((row) => (
          <tr key={row.id} className="hover:bg-slate-50">
            {columns.map((c) => (
              <td key={c.key.toString()} className="p-3 border-b">
                {c.render
                  ? c.render(row)
                  : (row[c.key as keyof T] as ReactNode)}
              </td>
            ))}
            {canEdit && (
              <td className="p-3 border-b">
                {onEdit && (
                  <button onClick={() => onEdit(row)} className="text-blue-600 mr-2">
                    {t('common.button.edit')}
                  </button>
                )}
                {onDelete && (
                  <button onClick={() => onDelete(row)} className="text-red-600">
                    {t('common.button.delete')}
                  </button>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
