import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Line, useLineCreate, useLineUpdate } from '@/api/master/lines';
import MasterFormModal from './MasterFormModal';

const schema = z.object({
  code: z.string().min(2).max(50).regex(/^[A-Z0-9_-]+$/),
  nameVi: z.string().min(1).max(200),
  nameJa: z.string().max(200).optional(),
});

type FormData = z.infer<typeof schema>;

type Props = { open: boolean; line: Line | null; onClose: () => void };

export default function LineFormModal({ open, line, onClose }: Props) {
  const { t } = useTranslation();
  const create = useLineCreate();
  const update = useLineUpdate(line?.id ?? 0);

  return (
    <MasterFormModal<FormData>
      open={open}
      isEdit={!!line}
      onClose={onClose}
      resolver={zodResolver(schema)}
      defaultValues={
        line
          ? { code: line.code, nameVi: line.nameVi, nameJa: line.nameJa ?? '' }
          : { code: '', nameVi: '', nameJa: '' }
      }
      onSubmit={async (data) => {
        if (line) {
          await update.mutateAsync({
            nameVi: data.nameVi,
            nameJa: data.nameJa,
            status: line.status,
            version: line.version,
          });
        } else {
          await create.mutateAsync(data);
        }
      }}
      fields={(register, errors) => (
        <>
          <div>
            <label className="block text-sm">{t('common.label.name_vi')}</label>
            <input {...register('nameVi')} className="w-full border rounded px-2 py-1" />
            {errors.nameVi && <p className="text-red-500 text-xs">{errors.nameVi.message}</p>}
          </div>
          <div>
            <label className="block text-sm">{t('common.label.name_ja')}</label>
            <input {...register('nameJa')} className="w-full border rounded px-2 py-1" />
          </div>
        </>
      )}
    />
  );
}
