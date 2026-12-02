import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Customer, useCustomerCreate, useCustomerUpdate } from '@/api/master/customers';
import MasterFormModal from './MasterFormModal';

const schema = z.object({
  code: z.string().min(2).max(50).regex(/^[A-Z0-9_-]+$/),
  nameVi: z.string().min(1).max(200),
  nameJa: z.string().max(200).optional(),
  country: z.string().max(2).optional(),
});

type FormData = z.infer<typeof schema>;

type Props = { open: boolean; customer: Customer | null; onClose: () => void };

export default function CustomerFormModal({ open, customer, onClose }: Props) {
  const { t } = useTranslation();
  const create = useCustomerCreate();
  const update = useCustomerUpdate(customer?.id ?? 0);

  return (
    <MasterFormModal<FormData>
      open={open}
      isEdit={!!customer}
      onClose={onClose}
      resolver={zodResolver(schema)}
      defaultValues={
        customer
          ? {
              code: customer.code,
              nameVi: customer.nameVi,
              nameJa: customer.nameJa ?? '',
              country: customer.country ?? '',
            }
          : { code: '', nameVi: '', nameJa: '', country: '' }
      }
      onSubmit={async (data) => {
        if (customer) {
          await update.mutateAsync({
            nameVi: data.nameVi,
            nameJa: data.nameJa,
            country: data.country,
            status: customer.status,
            version: customer.version,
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
            <label className="block text-sm">{t('common.label.country')}</label>
            <input {...register('country')} maxLength={2} className="w-full border rounded px-2 py-1" />
          </div>
        </>
      )}
    />
  );
}
