import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/auth';
import {
  useAccounts,
  useCreateAccount,
  useUpdateRole,
  useUpdateStatus,
  useResetPassword,
  useDeleteAccount,
} from '@/api/users/users';
import type { Account, AccountRole } from '@/api/users/types';
import { ApiErrorObject } from '@/api/envelope';
import ModalShell from '@/components/common/ModalShell';
import ConfirmDialog from '@/components/common/ConfirmDialog';

/** Bốn vai trò của hệ thống — dùng chung cho cả select đổi vai trò lẫn form tạo tài khoản, để
 *  hai chỗ không bao giờ lệch nhau. Quyền của từng vai trò sửa ở màn "Vai trò & quyền". */
const ROLE_OPTIONS = ['ADMIN', 'QC_MANAGER', 'QC_LEADER', 'OPERATOR', 'VIEWER'] as const;

export default function AccountsSection() {
  const { t } = useTranslation();
  const myId = useAuthStore((s) => s.user?.id);
  const { data: accounts } = useAccounts();
  const updateRole = useUpdateRole();
  const updateStatus = useUpdateStatus();
  const del = useDeleteAccount();
  const [pendingDelete, setPendingDelete] = useState<Account | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingReset, setPendingReset] = useState<Account | null>(null);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleteError(null);
    try {
      await del.mutateAsync(pendingDelete.id);
      setPendingDelete(null);
    } catch (e) {
      // Keep the modal open and show the localized backend error rather than failing silently.
      setDeleteError(e instanceof ApiErrorObject ? e.message : 'Error');
    }
  };
  const closeDelete = () => {
    setDeleteError(null);
    setPendingDelete(null);
  };

  return (
    <section id="accounts" className="panel p-6">
      <div className="flex items-center justify-between mb-3">
        <div className="section-title" style={{ marginBottom: 0 }}>{t('settings.accounts.section')}</div>
        <button className="btn btn-ghost" id="add-account" onClick={() => setCreateOpen(true)}>
          {t('settings.accounts.addAccount')}
        </button>
      </div>

      <table className="w-full text-sm" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
        <thead>
          <tr style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)', fontSize: 10.5, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            <th className="text-left py-2 font-semibold">{t('settings.accounts.col.name')}</th>
            <th className="text-left font-semibold">{t('settings.accounts.col.username')}</th>
            <th className="text-left font-semibold">{t('settings.accounts.col.email')}</th>
            <th className="text-left font-semibold" style={{ width: 130 }}>{t('settings.accounts.col.role')}</th>
            <th className="text-left font-semibold" style={{ width: 120 }}>{t('settings.accounts.col.status')}</th>
            <th className="text-right font-semibold" style={{ width: 150 }} />
          </tr>
        </thead>
        <tbody id="accounts-tbody">
          {(accounts ?? []).map((a) => {
            const isSelf = a.id === myId;
            return (
              <tr key={a.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
                <td className="py-2 font-semibold">
                  {a.fullName}
                  {isSelf && <span className="help" style={{ marginLeft: 8 }}>({t('settings.accounts.self')})</span>}
                </td>
                <td className="numeric" style={{ color: 'var(--text)' }}>{a.username}</td>
                <td className="numeric" style={{ color: 'var(--text)' }}>{a.email}</td>
                <td>
                  <select
                    className="select"
                    style={{ width: 120 }}
                    value={a.role}
                    disabled={isSelf || updateRole.isPending}
                    onChange={(e) => updateRole.mutate({ id: a.id, role: e.target.value as AccountRole })}
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>{t(`settings.accounts.role.${r.toLowerCase()}`)}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <span style={{ color: a.status === 'ACTIVE' ? 'var(--success)' : 'var(--muted)' }}>
                    {a.status === 'ACTIVE' ? t('settings.accounts.status.active') : t('settings.accounts.status.inactive')}
                  </span>
                </td>
                <td className="text-right">
                  <button
                    className="btn-link"
                    style={{ fontSize: 12, marginRight: 14 }}
                    disabled={isSelf}
                    onClick={() => setPendingReset(a)}
                  >
                    {t('settings.accounts.action.resetPassword')}
                  </button>
                  <button
                    className="btn-link"
                    style={{ fontSize: 12, marginRight: 14 }}
                    disabled={isSelf || updateStatus.isPending}
                    onClick={() =>
                      updateStatus.mutate({ id: a.id, status: a.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })
                    }
                  >
                    {a.status === 'ACTIVE' ? t('settings.accounts.action.lock') : t('settings.accounts.action.unlock')}
                  </button>
                  <button
                    className="btn-link"
                    style={{ color: 'var(--danger)', fontSize: 12 }}
                    disabled={isSelf}
                    onClick={() => setPendingDelete(a)}
                  >
                    {t('settings.accounts.action.delete')}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {createOpen && <CreateAccountModal onClose={() => setCreateOpen(false)} />}

      {pendingReset && (
        <ResetPasswordModal account={pendingReset} onClose={() => setPendingReset(null)} />
      )}

      {pendingDelete && (
        <ConfirmDialog
          idPrefix="del-account"
          title={t('settings.accounts.deleteModal.title')}
          body={t('settings.accounts.deleteModal.body', {
            name: pendingDelete.fullName || t('settings.accounts.deleteModal.thisAccount'),
          })}
          cancelLabel={t('settings.accounts.deleteModal.cancel')}
          confirmLabel={t('settings.accounts.deleteModal.confirm')}
          loading={del.isPending}
          error={deleteError}
          onCancel={closeDelete}
          onConfirm={confirmDelete}
        />
      )}
    </section>
  );
}

function CreateAccountModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateAccount();
  const [apiError, setApiError] = useState<string | null>(null);

  const schema = z.object({
    username: z.string().min(1, t('settings.accounts.validation.usernameRequired')),
    fullName: z.string().min(1, t('settings.accounts.validation.fullNameRequired')),
    email: z.string().email(t('settings.accounts.validation.emailInvalid')),
    role: z.enum(ROLE_OPTIONS),
    password: z.string().min(6, t('settings.accounts.validation.passwordMin')),
  });
  type Form = z.infer<typeof schema>;

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { role: 'VIEWER' },
  });

  const submit = handleSubmit(async (v) => {
    setApiError(null);
    try {
      await create.mutateAsync(v);
      onClose();
    } catch (e) {
      // Backend guard failures (duplicate username/email, 422s) arrive as ApiErrorObject with the
      // localized message already resolved by the API client — same pattern as the master modals.
      if (e instanceof ApiErrorObject) setApiError(e.message);
      else setApiError('Error');
    }
  });

  return (
    <ModalShell onClose={onClose} labelledBy="ca-title" maxWidth={460} id="create-account-modal">
      <form onSubmit={submit}>
        <h3 id="ca-title" className="text-lg font-bold mb-4" style={{ color: 'var(--text)' }}>{t('settings.accounts.create.title')}</h3>
        <div className="flex flex-col gap-3">
          <label className="label">{t('settings.accounts.create.username')}
            <input className="input mt-1" id="ca-username" {...register('username')} />
            {errors.username && <div className="help" style={{ color: 'var(--danger)' }}>{errors.username.message}</div>}
          </label>
          <label className="label">{t('settings.accounts.create.fullName')}
            <input className="input mt-1" id="ca-fullname" {...register('fullName')} />
            {errors.fullName && <div className="help" style={{ color: 'var(--danger)' }}>{errors.fullName.message}</div>}
          </label>
          <label className="label">{t('settings.accounts.create.email')}
            <input className="input mt-1" id="ca-email" {...register('email')} />
            {errors.email && <div className="help" style={{ color: 'var(--danger)' }}>{errors.email.message}</div>}
          </label>
          <label className="label">{t('settings.accounts.create.role')}
            <select className="select mt-1" id="ca-role" {...register('role')}>
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>{t(`settings.accounts.role.${r.toLowerCase()}`)}</option>
              ))}
            </select>
          </label>
          <label className="label">{t('settings.accounts.create.password')}
            <input className="input mt-1" id="ca-password" type="password" autoComplete="new-password" {...register('password')} />
            {errors.password &&<div className="help" style={{ color: 'var(--danger)' }}>{errors.password.message}</div>}
          </label>
          {apiError && <div className="help" id="ca-error" style={{ color: 'var(--danger)' }}>{apiError}</div>}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('settings.accounts.create.cancel')}</button>
          <button type="submit" className="btn btn-primary" id="ca-submit" disabled={isSubmitting}>
            {t('settings.accounts.create.submit')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ResetPasswordModal({ account, onClose }: { account: Account; onClose: () => void }) {
  const { t } = useTranslation();
  const reset = useResetPassword();
  const [apiError, setApiError] = useState<string | null>(null);

  const schema = z
    .object({
      password: z.string().min(6, t('settings.accounts.validation.passwordMin')),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, {
      path: ['confirm'],
      message: t('settings.accounts.reset.mismatch'),
    });
  type Form = z.infer<typeof schema>;

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
  });

  const submit = handleSubmit(async (v) => {
    setApiError(null);
    try {
      await reset.mutateAsync({ id: account.id, password: v.password });
      onClose();
    } catch (e) {
      if (e instanceof ApiErrorObject) setApiError(e.message);
      else setApiError('Error');
    }
  });

  const who = account.fullName || account.username;

  return (
    <ModalShell onClose={onClose} labelledBy="rp-title" maxWidth={420} id="reset-password-modal">
      <form onSubmit={submit}>
        <h3 id="rp-title" className="text-lg font-bold mb-1" style={{ color: 'var(--text)' }}>
          {t('settings.accounts.reset.title')}
        </h3>
        <div className="help mb-4">{t('settings.accounts.reset.subtitle', { name: who })}</div>
        <div className="flex flex-col gap-3">
          <label className="label">{t('settings.accounts.reset.password')}
            <input className="input mt-1" id="rp-password" type="password" autoComplete="new-password" {...register('password')} />
            {errors.password && <div className="help" style={{ color: 'var(--danger)' }}>{errors.password.message}</div>}
          </label>
          <label className="label">{t('settings.accounts.reset.confirm')}
            <input className="input mt-1" id="rp-confirm" type="password" autoComplete="new-password" {...register('confirm')} />
            {errors.confirm && <div className="help" style={{ color: 'var(--danger)' }}>{errors.confirm.message}</div>}
          </label>
          {apiError && <div className="help" id="rp-error" style={{ color: 'var(--danger)' }}>{apiError}</div>}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('settings.accounts.reset.cancel')}</button>
          <button type="submit" className="btn btn-primary" id="rp-submit" disabled={isSubmitting}>
            {t('settings.accounts.reset.submit')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
