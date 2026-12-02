import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { Customer, useCustomerCreate, useCustomerUpdate } from '@/api/master/customers';
import { ApiErrorObject } from '@/api/envelope';
import ModalShell from '@/components/common/ModalShell';

// Only Mã (code) + Tên are managed here (per request). Country, if already set on a customer,
// is preserved untouched on edit — see the update payload below.
const schema = z.object({
  code: z.string().min(2).max(50).regex(/^[A-Z0-9_-]+$/),
  nameVi: z.string().min(1).max(200),
  nameJa: z.string().max(200).optional(),
});
type FormData = z.infer<typeof schema>;

export default function CustomerSettingsModal({
  customer,
  onClose,
}: {
  customer: Customer | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useCustomerCreate();
  const update = useCustomerUpdate(customer?.id ?? 0);
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: customer
      ? { code: customer.code, nameVi: customer.nameVi, nameJa: customer.nameJa ?? '' }
      : { code: '', nameVi: '', nameJa: '' },
  });

  const submit = handleSubmit(async (data) => {
    setApiError(null);
    try {
      if (customer) {
        await update.mutateAsync({
          nameVi: data.nameVi,
          nameJa: data.nameJa,
          // Preserve any existing country unchanged (not editable in this simplified form).
          country: customer.country ?? undefined,
          status: customer.status,
          version: customer.version,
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
    <ModalShell onClose={onClose} labelledBy="cust-title" maxWidth={460} id="customer-settings-modal">
      <form onSubmit={submit}>
        <h3 id="cust-title" className="text-lg font-bold mb-4" style={{ color: 'var(--text)' }}>
          {t(customer ? 'settings.customers.modal.editTitle' : 'settings.customers.modal.createTitle')}
        </h3>
        <div className="flex flex-col gap-3">
          <label className="label">{t('settings.customers.fields.code')}
            <input className="input mt-1" id="cust-code" disabled={!!customer} {...register('code')} />
            {errors.code && <div className="help" style={{ color: 'var(--danger)' }}>{errors.code.message}</div>}
          </label>
          <label className="label">{t('settings.customers.fields.name')}
            <input className="input mt-1" id="cust-name-vi" {...register('nameVi')} />
            {errors.nameVi && <div className="help" style={{ color: 'var(--danger)' }}>{errors.nameVi.message}</div>}
          </label>
          <label className="label">{t('settings.customers.fields.nameOther')}
            <input className="input mt-1" {...register('nameJa')} />
          </label>
          {apiError && <div className="help" id="cust-error" style={{ color: 'var(--danger)' }}>{apiError}</div>}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.button.cancel')}</button>
          <button type="submit" className="btn btn-primary" id="cust-submit" disabled={isSubmitting}>
            {t('common.button.submit')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
