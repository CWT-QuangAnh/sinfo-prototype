import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import {
  IpqcCode,
  IpqcMachine,
  IPQC_MACHINES,
  useIpqcCodeCreate,
  useIpqcCodeUpdate,
} from '@/api/master/ipqc-codes';
import { ApiErrorObject } from '@/api/envelope';
import ModalShell from '@/components/common/ModalShell';
import { machineName } from './ipqcMachineName';

const schema = z.object({
  code: z.string().trim().min(1, 'required').max(100),
  name: z.string().trim().max(200).optional(),
  model: z.string().trim().max(60).optional(),
  bobin: z.string().trim().max(60).optional(),
  machine: z.enum(IPQC_MACHINES),
})
  // A bobin entry names one model; without it the lot falls back to the noisy sheet-title model.
  .refine((v) => !v.bobin || !!v.model, { path: ['model'], message: 'modelRequired' });

type FormIn = z.input<typeof schema>;

export default function IpqcCodeSettingsModal({
  entry,
  onClose,
}: {
  entry: IpqcCode | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useIpqcCodeCreate();
  const update = useIpqcCodeUpdate(entry?.id ?? 0);
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormIn>({
    resolver: zodResolver(schema),
    defaultValues: entry
      ? {
          code: entry.code,
          name: entry.name ?? '',
          model: entry.model ?? '',
          bobin: entry.bobin ?? '',
          machine: entry.machine,
        }
      : { code: '', name: '', model: '', bobin: '', machine: 'JAM' as IpqcMachine },
  });

  const submit = handleSubmit(async (raw) => {
    setApiError(null);
    const data = schema.parse(raw);
    try {
      if (entry) {
        await update.mutateAsync({
          code: data.code,
          name: data.name || undefined,
          model: data.model || undefined,
          bobin: data.bobin || undefined,
          machine: data.machine,
          status: entry.status,
          version: entry.version,
        });
      } else {
        await create.mutateAsync({
          code: data.code,
          name: data.name || undefined,
          model: data.model || undefined,
          bobin: data.bobin || undefined,
          machine: data.machine,
        });
      }
      onClose();
    } catch (e) {
      setApiError(e instanceof ApiErrorObject ? e.message : 'Error');
    }
  });

  const err = (key?: string) => (key ? t(`settings.ipqcCodes.error.${key}`, key) : null);

  return (
    <ModalShell onClose={onClose} labelledBy="ipqcc-title" maxWidth={460} id="ipqc-code-settings-modal">
      <form onSubmit={submit}>
        <h3 id="ipqcc-title" className="text-lg font-bold mb-4" style={{ color: 'var(--text)' }}>
          {t(entry ? 'settings.ipqcCodes.modal.editTitle' : 'settings.ipqcCodes.modal.createTitle')}
        </h3>
        <div className="flex flex-col gap-3">
          <label className="label">{t('settings.ipqcCodes.fields.code')}
            <input className="input mt-1" id="ipqcc-code" {...register('code')} />
            {errors.code && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err(errors.code.message)}</div>
            )}
          </label>
          <label className="label">{t('settings.ipqcCodes.fields.name')}
            <input className="input mt-1" id="ipqcc-name" {...register('name')} />
          </label>
          <label className="label">{t('settings.ipqcCodes.fields.model')}
            <input className="input mt-1" id="ipqcc-model" {...register('model')} />
            {errors.model && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err(errors.model.message)}</div>
            )}
          </label>
          <label className="label">{t('settings.ipqcCodes.fields.bobin')}
            <input className="input mt-1" id="ipqcc-bobin" {...register('bobin')} />
            <div className="help">{t('settings.ipqcCodes.bobinHelp')}</div>
          </label>
          <label className="label">{t('settings.ipqcCodes.fields.machine')}
            <select className="input mt-1" id="ipqcc-machine" {...register('machine')}>
              {IPQC_MACHINES.map((m) => (
                <option key={m} value={m}>{machineName(m)}</option>
              ))}
            </select>
            {errors.machine && (
              <div className="help" style={{ color: 'var(--danger)' }}>{err('machineRequired')}</div>
            )}
          </label>
          {apiError && <div className="help" id="ipqcc-error" style={{ color: 'var(--danger)' }}>{apiError}</div>}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.button.cancel')}</button>
          <button type="submit" className="btn btn-primary" id="ipqcc-submit" disabled={isSubmitting}>
            {t('common.button.submit')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
