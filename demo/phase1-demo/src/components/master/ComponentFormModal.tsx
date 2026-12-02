import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import {
  Component,
  useComponentCreate,
  useComponentUpdate,
} from '@/api/master/components';
import { useSupplierOptions } from '@/api/master/suppliers';
import { useCategoryOptions } from '@/api/master/categories';
import { useCustomerOptions } from '@/api/master/customers';
import { ApiErrorObject } from '@/api/envelope';
import ModalShell from '@/components/common/ModalShell';

// Empty string from <select> coerces to undefined (optional FK).
const optionalId = z.preprocess(
  (v) => (v === '' || v === undefined ? undefined : Number(v)),
  z.number().int().positive().optional(),
);

const schema = z.object({
  code: z.string().min(2).max(100).regex(/^[A-Z0-9_-]+$/),
  nameVi: z.string().min(1).max(300),
  nameJa: z.string().max(300).optional(),
  drawingNo: z.string().max(100).optional(),
  supplierId: optionalId,
  categoryId: optionalId,
  customerId: optionalId,
});

type FormData = z.input<typeof schema>;

type Props = { open: boolean; component: Component | null; onClose: () => void };

export default function ComponentFormModal({ open, component, onClose }: Props) {
  const { t } = useTranslation();
  const create = useComponentCreate();
  const update = useComponentUpdate(component?.id ?? 0);
  const suppliers = useSupplierOptions();
  const categories = useCategoryOptions();
  const customers = useCustomerOptions();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: component
      ? {
          code: component.code,
          nameVi: component.nameVi,
          nameJa: component.nameJa ?? '',
          drawingNo: component.drawingNo ?? '',
          supplierId: component.supplierId ?? undefined,
          categoryId: component.categoryId ?? undefined,
          customerId: component.customerId ?? undefined,
        }
      : { code: '', nameVi: '', nameJa: '', drawingNo: '' },
  });

  if (!open) return null;

  const onSubmit = async (raw: FormData) => {
    setSubmitError(null);
    const data = schema.parse(raw);
    try {
      if (component) {
        await update.mutateAsync({
          nameVi: data.nameVi,
          nameJa: data.nameJa,
          drawingNo: data.drawingNo,
          supplierId: data.supplierId,
          categoryId: data.categoryId,
          customerId: data.customerId,
          status: component.status,
          version: component.version,
        });
      } else {
        await create.mutateAsync(data);
      }
      reset();
      onClose();
    } catch (err) {
      if (err instanceof ApiErrorObject) setSubmitError(err.message);
    }
  };

  return (
    <ModalShell
      onClose={onClose}
      labelledBy="component-form-title"
      maxWidth={384}
      panelClassName="bg-white p-6 rounded"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
        <h2 id="component-form-title" className="text-xl font-semibold">
          {component ? t('common.button.edit') : t('common.button.create')}
        </h2>
        <div>
          <label className="block text-sm">{t('common.label.code')}</label>
          <input
            {...register('code')}
            readOnly={!!component}
            className="w-full border rounded px-2 py-1 read-only:bg-slate-100"
          />
          {errors.code && <p className="text-red-500 text-xs">{errors.code.message}</p>}
        </div>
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
          <label className="block text-sm">{t('common.label.drawing_no')}</label>
          <input {...register('drawingNo')} className="w-full border rounded px-2 py-1" />
        </div>
        <div>
          <label className="block text-sm">{t('common.label.supplier')}</label>
          <select {...register('supplierId')} className="w-full border rounded px-2 py-1">
            <option value="">{t('common.label.none')}</option>
            {suppliers.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.nameVi}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm">{t('common.label.category')}</label>
          <select {...register('categoryId')} className="w-full border rounded px-2 py-1">
            <option value="">{t('common.label.none')}</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.nameVi}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm">{t('common.label.customer')}</label>
          <select {...register('customerId')} className="w-full border rounded px-2 py-1">
            <option value="">{t('common.label.none')}</option>
            {customers.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.nameVi}
              </option>
            ))}
          </select>
        </div>
        {submitError && <p className="text-red-600 text-xs">{submitError}</p>}
        <div className="flex justify-end gap-2 pt-3">
          <button type="button" onClick={onClose} className="px-4 py-1 border rounded">
            {t('common.button.cancel')}
          </button>
          <button type="submit" className="px-4 py-1 bg-blue-600 text-white rounded">
            {t('common.button.save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
