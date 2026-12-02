import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { IqcComponent, useIqcComponentCreate, useIqcComponentUpdate } from '@/api/master/iqc-components';
import { ApiErrorObject } from '@/api/envelope';
import ModalShell from '@/components/common/ModalShell';
import MultiSelectSuppliers from '@/components/common/MultiSelectSuppliers';

const schema = z.object({
  name: z.string().trim().max(200).optional(),
  code: z.string().trim().min(1, 'required').max(100),
  supplierIds: z.array(z.number().int().positive()).min(1, 'supplierRequired'),
});

type FormIn = z.input<typeof schema>;

export default function IqcComponentSettingsModal({
  entry,
  onClose,
}: {
  entry: IqcComponent | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useIqcComponentCreate();
  const update = useIqcComponentUpdate(entry?.id ?? 0);
  const [apiError, setApiError] = useState<string | null>(null);
  const [supplierIds, setSupplierIds] = useState<number[]>(entry?.supplierIds ?? []);

  const {
    register,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<FormIn>({
    resolver: zodResolver(schema),
    defaultValues: entry
      ? { name: entry.name ?? '', code: entry.code, supplierIds: entry.supplierIds }
      : { name: '', code: '', supplierIds: [] },
  });

  const onSuppliers = (ids: number[]) => {
    setSupplierIds(ids);
    setValue('supplierIds', ids);
    if (ids.length > 0) clearErrors('supplierIds');
  };

  const submit = handleSubmit(async (raw) => {
    setApiError(null);
    const data = schema.parse({ ...raw, supplierIds });
    try {
      if (entry) {
        await update.mutateAsync({
          name: data.name || undefined,
          code: data.code,
          supplierIds: data.supplierIds,
          status: entry.status,
          version: entry.version,
        });
      } else {
        await create.mutateAsync({
          name: data.name || undefined,
          code: data.code,
          supplierIds: data.supplierIds,
        });
      }
      onClose();
    } catch (e) {
      setApiError(e instanceof ApiErrorObject ? e.message : 'Error');
    }
  });

  const err = (key?: string) => (key ? t(`settings.iqcComponents.error.${key}`, key) : null);

  return (
    <ModalShell onClose={onClose} labelledBy="iqcc-title" maxWidth={460} id="iqc-component-settings-modal">
      <form onSubmit={submit}>
        <h3 id="iqcc-title" className="text-lg font-bold mb-4" style={{ color: 'var(--text)' }}>
          {t(entry ? 'settings.iqcComponents.modal.editTitle' : 'settings.iqcComponents.modal.createTitle')}
        </h3>
        <div className="flex flex-col gap-3">
          <label className="label">{t('settings.iqcComponents.fields.name')}
            <input className="input mt-1" id="iqcc-name" {...register('name')} />
          </label>
          <label className="label">{t('settings.iqcComponents.fields.code')}
            <input className="input mt-1" id="iqcc-code" {...register('code')} />
            {errors.code && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err(errors.code.message)}</div>
            )}
          </label>
          <div className="label">{t('settings.iqcComponents.fields.suppliers')}
            <div className="mt-1">
              <MultiSelectSuppliers id="iqcc-suppliers" value={supplierIds} onChange={onSuppliers} />
            </div>
            {errors.supplierIds && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err('supplierRequired')}</div>
            )}
          </div>
          {apiError && <div className="help" id="iqcc-error" style={{ color: 'var(--danger)' }}>{apiError}</div>}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.button.cancel')}</button>
          <button type="submit" className="btn btn-primary" id="iqcc-submit" disabled={isSubmitting}>
            {t('common.button.submit')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
