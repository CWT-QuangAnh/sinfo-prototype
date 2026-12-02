import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { Supplier, useSupplierCreate, useSupplierUpdate } from '@/api/master/suppliers';
import MasterFormModal from './MasterFormModal';

const schema = z.object({
  code: z.string().min(2).max(50).regex(/^[A-Z0-9_-]+$/),
  nameVi: z.string().min(1).max(200),
  nameJa: z.string().max(200).optional(),
  contactName: z.string().max(100).optional(),
  contactEmail: z.string().email().max(200).optional().or(z.literal('')),
  contactPhone: z.string().max(50).optional(),
  address: z.string().max(500).optional(),
});

type FormData = z.infer<typeof schema>;

type Props = { open: boolean; supplier: Supplier | null; onClose: () => void };

export default function SupplierFormModal({ open, supplier, onClose }: Props) {
  const { t } = useTranslation();
  const create = useSupplierCreate();
  const update = useSupplierUpdate(supplier?.id ?? 0);

  return (
    <MasterFormModal<FormData>
      open={open}
      isEdit={!!supplier}
      onClose={onClose}
      resolver={zodResolver(schema)}
      defaultValues={
        supplier
          ? {
              code: supplier.code,
              nameVi: supplier.nameVi,
              nameJa: supplier.nameJa ?? '',
              contactName: supplier.contactName ?? '',
              contactEmail: supplier.contactEmail ?? '',
              contactPhone: supplier.contactPhone ?? '',
              address: supplier.address ?? '',
            }
          : { code: '', nameVi: '', nameJa: '', contactName: '', contactEmail: '', contactPhone: '', address: '' }
      }
      onSubmit={async (data) => {
        const contactEmail = data.contactEmail || undefined;
        if (supplier) {
          await update.mutateAsync({
            nameVi: data.nameVi,
            nameJa: data.nameJa,
            contactName: data.contactName,
            contactEmail,
            contactPhone: data.contactPhone,
            address: data.address,
            status: supplier.status,
            version: supplier.version,
          });
        } else {
          await create.mutateAsync({ ...data, contactEmail });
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
            <label className="block text-sm">{t('common.label.contact_name')}</label>
            <input {...register('contactName')} className="w-full border rounded px-2 py-1" />
          </div>
          <div>
            <label className="block text-sm">{t('common.label.contact_email')}</label>
            <input {...register('contactEmail')} className="w-full border rounded px-2 py-1" />
            {errors.contactEmail && (
              <p className="text-red-500 text-xs">{errors.contactEmail.message}</p>
            )}
          </div>
          <div>
            <label className="block text-sm">{t('common.label.contact_phone')}</label>
            <input {...register('contactPhone')} className="w-full border rounded px-2 py-1" />
          </div>
          <div>
            <label className="block text-sm">{t('common.label.address')}</label>
            <input {...register('address')} className="w-full border rounded px-2 py-1" />
          </div>
        </>
      )}
    />
  );
}
