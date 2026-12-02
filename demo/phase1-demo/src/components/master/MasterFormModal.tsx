import { type ReactNode, useState } from 'react';
import {
  useForm,
  type DefaultValues,
  type FieldErrors,
  type FieldValues,
  type Path,
  type Resolver,
  type UseFormRegister,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ApiErrorObject } from '@/api/envelope';
import ModalShell from '@/components/common/ModalShell';

/**
 * Shared create/edit modal for the master reference-data forms. Every <Entity>FormModal repeated the
 * same shell: the `if (!open) return null` guard, the backdrop + `bg-white p-6 rounded w-96 space-y-3`
 * form, the edit/create h2, the read-only-on-edit `code` field, a submitError line, and the cancel/
 * save buttons — plus the same submit lifecycle (clear error → run → reset() + onClose(), catching
 * ApiErrorObject into the error line). Only the schema, the middle fields, and the create-vs-update
 * payload differ; those come in via `resolver`, the `fields` render-prop, and `onSubmit`. The caller
 * still owns its mutation hooks (so OCC version round-trips, FK selects, etc. stay per-entity).
 *
 * ComponentFormModal is intentionally NOT migrated: its schema uses a z.input/parse preprocess for
 * optional FK ids and it fetches three option lists, which this shell deliberately does not model.
 */
interface MasterFormModalProps<TForm extends FieldValues & { code: string }> {
  open: boolean;
  /** True when editing an existing row (drives the h2 + the read-only `code`). */
  isEdit: boolean;
  onClose: () => void;
  resolver: Resolver<TForm>;
  defaultValues: DefaultValues<TForm>;
  onSubmit: (data: TForm) => Promise<void>;
  /** The per-entity fields rendered between the shared `code` field and the buttons. */
  fields: (register: UseFormRegister<TForm>, errors: FieldErrors<TForm>) => ReactNode;
}

export default function MasterFormModal<TForm extends FieldValues & { code: string }>({
  open,
  isEdit,
  onClose,
  resolver,
  defaultValues,
  onSubmit,
  fields,
}: MasterFormModalProps<TForm>) {
  const { t } = useTranslation();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<TForm>({ resolver, defaultValues });

  if (!open) return null;

  const submit = handleSubmit(async (data) => {
    setSubmitError(null);
    try {
      await onSubmit(data);
      reset();
      onClose();
    } catch (err) {
      if (err instanceof ApiErrorObject) setSubmitError(err.message);
    }
  });

  return (
    <ModalShell
      onClose={onClose}
      labelledBy="master-form-title"
      maxWidth={384}
      panelClassName="bg-white p-6 rounded"
    >
      <form onSubmit={submit} className="space-y-3">
        <h2 id="master-form-title" className="text-xl font-semibold">
          {isEdit ? t('common.button.edit') : t('common.button.create')}
        </h2>
        <div>
          <label className="block text-sm">{t('common.label.code')}</label>
          <input
            {...register('code' as Path<TForm>)}
            readOnly={isEdit}
            className="w-full border rounded px-2 py-1 read-only:bg-slate-100"
          />
          {errors.code && <p className="text-red-500 text-xs">{String(errors.code.message)}</p>}
        </div>
        {fields(register, errors)}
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
