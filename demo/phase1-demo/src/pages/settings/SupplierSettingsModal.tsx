import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { Supplier, useSupplierCreate, useSupplierUpdate } from '@/api/master/suppliers';
import { ApiErrorObject } from '@/api/envelope';
import ModalShell from '@/components/common/ModalShell';

// Only Mã (code) + Tên are managed here (per request). Contact fields, if already set on a
// supplier, are preserved untouched on edit — see the update payload below.
const schema = z.object({
  code: z.string().min(2).max(50).regex(/^[A-Z0-9_-]+$/),
  nameVi: z.string().min(1).max(200),
  nameJa: z.string().max(200).optional(),
});
type FormData = z.infer<typeof schema>;

export default function SupplierSettingsModal({
  supplier,
  onClose,
}: {
  supplier: Supplier | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useSupplierCreate();
  const update = useSupplierUpdate(supplier?.id ?? 0);
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: supplier
      ? { code: supplier.code, nameVi: supplier.nameVi, nameJa: supplier.nameJa ?? '' }
      : { code: '', nameVi: '', nameJa: '' },
  });

  const submit = handleSubmit(async (data) => {
    setApiError(null);
    try {
      if (supplier) {
        await update.mutateAsync({
          nameVi: data.nameVi,
          nameJa: data.nameJa,
          // Preserve any existing contact info unchanged (not editable in this simplified form).
          contactName: supplier.contactName ?? undefined,
          contactEmail: supplier.contactEmail ?? undefined,
          contactPhone: supplier.contactPhone ?? undefined,
          address: supplier.address ?? undefined,
          status: supplier.status,
          version: supplier.version,
        });
      } else {
        await create.mutateAsync({ code: data.code, nameVi: data.nameVi, nameJa: data.nameJa });
      }
      onClose();
    } catch (e) {
      setApiError(e instanceof ApiErrorObject ? e.message : 'Error');
    }
  });

  return (
    <ModalShell onClose={onClose} labelledBy="sup-title" maxWidth={460} id="supplier-settings-modal">
      <form onSubmit={submit}>
        <h3 id="sup-title" className="text-lg font-bold mb-4" style={{ color: 'var(--text)' }}>
          {t(supplier ? 'settings.suppliers.modal.editTitle' : 'settings.suppliers.modal.createTitle')}
        </h3>
        <div className="flex flex-col gap-3">
          <label className="label">{t('settings.suppliers.fields.code')}
            <input className="input mt-1" id="sup-code" disabled={!!supplier} {...register('code')} />
            {errors.code && <div className="help" style={{ color: 'var(--danger)' }}>{errors.code.message}</div>}
          </label>
          <label className="label">{t('settings.suppliers.fields.name')}
            <input className="input mt-1" id="sup-name-vi" {...register('nameVi')} />
            {errors.nameVi && <div className="help" style={{ color: 'var(--danger)' }}>{errors.nameVi.message}</div>}
          </label>
          <label className="label">{t('settings.suppliers.fields.nameOther')}
            <input className="input mt-1" {...register('nameJa')} />
          </label>
          {apiError && <div className="help" id="sup-error" style={{ color: 'var(--danger)' }}>{apiError}</div>}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.button.cancel')}</button>
          <button type="submit" className="btn btn-primary" id="sup-submit" disabled={isSubmitting}>
            {t('common.button.submit')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
