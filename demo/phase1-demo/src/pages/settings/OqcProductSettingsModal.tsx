import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import {
  OqcProduct,
  useOqcProductCreate,
  useOqcProductUpdate,
} from '@/api/master/oqc-products';
import { useCustomerOptions } from '@/api/master/customers';
import { ApiErrorObject } from '@/api/envelope';
import ModalShell from '@/components/common/ModalShell';

// Every field is required — a registry row must carry complete product information.
const schema = z.object({
  componentName: z.string().trim().min(1, 'required').max(200),
  componentCode: z.string().trim().min(1, 'required').max(100),
  customerPartCode: z.string().trim().min(1, 'required').max(100),
  model: z.string().trim().min(1, 'required').max(100),
  customerId: z.preprocess(
    (v) => (v === '' || v === undefined ? undefined : Number(v)),
    z.number({ required_error: 'customerRequired', invalid_type_error: 'customerRequired' })
      .int()
      .positive(),
  ),
});

type FormIn = z.input<typeof schema>;

export default function OqcProductSettingsModal({
  product,
  onClose,
}: {
  product: OqcProduct | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useOqcProductCreate();
  const update = useOqcProductUpdate(product?.id ?? 0);
  const customers = useCustomerOptions();
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormIn>({
    resolver: zodResolver(schema),
    defaultValues: product
      ? {
          componentName: product.componentName ?? '',
          componentCode: product.componentCode ?? '',
          customerPartCode: product.customerPartCode ?? '',
          model: product.model ?? '',
          customerId: String(product.customerId),
        }
      : { componentName: '', componentCode: '', customerPartCode: '', model: '', customerId: '' },
  });

  const submit = handleSubmit(async (raw) => {
    setApiError(null);
    const data = schema.parse(raw); // coerces customerId to number
    try {
      if (product) {
        await update.mutateAsync({
          componentName: data.componentName || undefined,
          componentCode: data.componentCode || undefined,
          customerPartCode: data.customerPartCode || undefined,
          model: data.model || undefined,
          customerId: data.customerId,
          status: product.status,
          version: product.version,
        });
      } else {
        await create.mutateAsync({
          componentName: data.componentName || undefined,
          componentCode: data.componentCode || undefined,
          customerPartCode: data.customerPartCode || undefined,
          model: data.model || undefined,
          customerId: data.customerId,
        });
      }
      onClose();
    } catch (e) {
      setApiError(e instanceof ApiErrorObject ? e.message : 'Error');
    }
  });

  const err = (key?: string) => (key ? t(`settings.oqcProducts.error.${key}`, key) : null);

  return (
    <ModalShell onClose={onClose} labelledBy="oqcp-title" maxWidth={460} id="oqc-product-settings-modal">
      <form onSubmit={submit}>
        <h3 id="oqcp-title" className="text-lg font-bold mb-4" style={{ color: 'var(--text)' }}>
          {t(product ? 'settings.oqcProducts.modal.editTitle' : 'settings.oqcProducts.modal.createTitle')}
        </h3>
        <div className="flex flex-col gap-3">
          <label className="label">{t('settings.oqcProducts.fields.componentName')}
            <input className="input mt-1" id="oqcp-name" {...register('componentName')} />
            {errors.componentName && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err(errors.componentName.message)}</div>
            )}
          </label>
          <label className="label">{t('settings.oqcProducts.fields.componentCode')}
            <input className="input mt-1" id="oqcp-comp-code" {...register('componentCode')} />
            {errors.componentCode && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err(errors.componentCode.message)}</div>
            )}
          </label>
          <label className="label">{t('settings.oqcProducts.fields.customerPartCode')}
            <input className="input mt-1" id="oqcp-cust-code" {...register('customerPartCode')} />
            {errors.customerPartCode && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err(errors.customerPartCode.message)}</div>
            )}
          </label>
          <label className="label">{t('settings.oqcProducts.fields.model')}
            <input className="input mt-1" id="oqcp-model" {...register('model')} />
            {errors.model && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err(errors.model.message)}</div>
            )}
          </label>
          <label className="label">{t('settings.oqcProducts.fields.customer')}
            <select className="input mt-1" id="oqcp-customer" {...register('customerId')}>
              <option value="">—</option>
              {customers.data?.map((c) => (
                <option key={c.id} value={c.id}>{c.code} — {c.nameVi}</option>
              ))}
            </select>
            {errors.customerId && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err('customerRequired')}</div>
            )}
          </label>
          {apiError && <div className="help" id="oqcp-error" style={{ color: 'var(--danger)' }}>{apiError}</div>}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.button.cancel')}</button>
          <button type="submit" className="btn btn-primary" id="oqcp-submit" disabled={isSubmitting}>
            {t('common.button.submit')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
