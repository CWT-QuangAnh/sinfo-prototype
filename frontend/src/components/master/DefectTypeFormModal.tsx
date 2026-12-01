import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { DefectType, useDefectTypeCreate, useDefectTypeUpdate } from '@/api/master/defect-types';
import MasterFormModal from './MasterFormModal';

const CAUSE_GROUPS = ['DESIGN', 'PRODUCTION', 'SUPPLIER'] as const;

const schema = z.object({
  code: z.string().min(2).max(50).regex(/^[A-Z0-9_-]+$/),
  nameVi: z.string().min(1).max(200),
  nameJa: z.string().max(200).optional(),
  causeGroup: z.enum(CAUSE_GROUPS),
});

type FormData = z.infer<typeof schema>;

type Props = { open: boolean; defectType: DefectType | null; onClose: () => void };

export default function DefectTypeFormModal({ open, defectType, onClose }: Props) {
  const { t } = useTranslation();
  const create = useDefectTypeCreate();
  const update = useDefectTypeUpdate(defectType?.id ?? 0);

  return (
    <MasterFormModal<FormData>
      open={open}
      isEdit={!!defectType}
      onClose={onClose}
      resolver={zodResolver(schema)}
      defaultValues={
        defectType
          ? {
              code: defectType.code,
              nameVi: defectType.nameVi,
              nameJa: defectType.nameJa ?? '',
              causeGroup: defectType.causeGroup,
            }
          : { code: '', nameVi: '', nameJa: '', causeGroup: 'PRODUCTION' }
      }
      onSubmit={async (data) => {
        if (defectType) {
          await update.mutateAsync({
            nameVi: data.nameVi,
            nameJa: data.nameJa,
            causeGroup: data.causeGroup,
            status: defectType.status,
            version: defectType.version,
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
          <div>
            <label className="block text-sm">{t('common.label.cause_group')}</label>
            <select {...register('causeGroup')} className="w-full border rounded px-2 py-1">
              {CAUSE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {t(`common.cause_group.${g.toLowerCase()}`)}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
    />
  );
}
