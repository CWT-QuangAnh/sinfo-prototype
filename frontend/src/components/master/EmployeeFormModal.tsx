import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Employee, useEmployeeCreate, useEmployeeUpdate } from '@/api/master/employees';
import MasterFormModal from './MasterFormModal';

const schema = z.object({
  code: z.string().min(2).max(50).regex(/^[A-Z0-9_-]+$/),
  fullName: z.string().min(1).max(200),
  position: z.string().max(100).optional(),
  department: z.string().max(100).optional(),
});

type FormData = z.infer<typeof schema>;

type Props = { open: boolean; employee: Employee | null; onClose: () => void };

export default function EmployeeFormModal({ open, employee, onClose }: Props) {
  const { t } = useTranslation();
  const create = useEmployeeCreate();
  const update = useEmployeeUpdate(employee?.id ?? 0);

  return (
    <MasterFormModal<FormData>
      open={open}
      isEdit={!!employee}
      onClose={onClose}
      resolver={zodResolver(schema)}
      defaultValues={
        employee
          ? {
              code: employee.code,
              fullName: employee.fullName,
              position: employee.position ?? '',
              department: employee.department ?? '',
            }
          : { code: '', fullName: '', position: '', department: '' }
      }
      onSubmit={async (data) => {
        if (employee) {
          await update.mutateAsync({
            fullName: data.fullName,
            position: data.position,
            department: data.department,
            status: employee.status,
            version: employee.version,
          });
        } else {
          await create.mutateAsync(data);
        }
      }}
      fields={(register, errors) => (
        <>
          <div>
            <label className="block text-sm">{t('common.label.full_name')}</label>
            <input {...register('fullName')} className="w-full border rounded px-2 py-1" />
            {errors.fullName && <p className="text-red-500 text-xs">{errors.fullName.message}</p>}
          </div>
          <div>
            <label className="block text-sm">{t('common.label.position')}</label>
            <input {...register('position')} className="w-full border rounded px-2 py-1" />
          </div>
          <div>
            <label className="block text-sm">{t('common.label.department')}</label>
            <input {...register('department')} className="w-full border rounded px-2 py-1" />
          </div>
        </>
      )}
    />
  );
}
