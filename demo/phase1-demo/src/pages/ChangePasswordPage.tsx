import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { useNavigate, Navigate } from 'react-router-dom';
import { useChangePasswordMutation } from '@/api/auth';
import { useAuthStore } from '@/store/auth';
import { ApiErrorObject } from '@/api/envelope';
import AuthShell from '@/components/auth/AuthShell';
import PasswordField from '@/components/auth/PasswordField';

const schema = z
  .object({
    oldPassword: z.string().min(6).max(100),
    newPassword: z.string().min(6).max(100),
    confirmPassword: z.string().min(6).max(100),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'auth.password_mismatch',
  });

type FormData = z.infer<typeof schema>;

/** Mirrors the mockup's password-strength scorer (0–4). */
function scorePassword(p: string): number {
  let s = 0;
  if (p.length >= 8) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/[0-9]/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p) && p.length >= 12) s++;
  return s;
}

const STRENGTH_KEYS = ['none', 'weak', 'medium', 'good', 'strong'] as const;
const STRENGTH_COLORS = [
  'var(--muted-2)',
  'var(--danger)',
  'var(--warn)',
  'var(--accent)',
  'var(--success)',
];

export default function ChangePasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const accessToken = useAuthStore((s) => s.accessToken);
  const clear = useAuthStore((s) => s.clear);
  const changeMut = useChangePasswordMutation();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });
  const [submitError, setSubmitError] = useState<string | null>(null);

  const newPassword = watch('newPassword') ?? '';
  const confirmPassword = watch('confirmPassword') ?? '';
  const score = scorePassword(newPassword);

  if (!accessToken) return <Navigate to="/login" replace />;

  const onSubmit = async (data: FormData) => {
    setSubmitError(null);
    try {
      await changeMut.mutateAsync(data);
      // Password rotated server-side; force a fresh login with the new credentials.
      clear();
      navigate('/login', { replace: true });
    } catch (err) {
      if (err instanceof ApiErrorObject) setSubmitError(err.message);
    }
  };

  return (
    <AuthShell>
      <div className="card">
        <div className="corner-accent tl" />
        <div className="corner-accent br" />

        <h1 className="text-xl font-bold" style={{ color: 'var(--accent-2)' }}>
          {t('auth.change_password_title')}
        </h1>
        <div className="text-sm" style={{ color: 'var(--muted)', marginTop: 4, marginBottom: 20 }}>
          {t('auth.change_password_subtitle')}
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div style={{ marginBottom: 16 }}>
            <div className="field-label">{t('common.label.old_password')}</div>
            <PasswordField
              id="cp-old"
              hasError={!!errors.oldPassword}
              autoComplete="current-password"
              registration={register('oldPassword')}
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <div className="field-label">{t('common.label.new_password')}</div>
            <PasswordField
              id="cp-new"
              hasError={!!errors.newPassword}
              autoComplete="new-password"
              registration={register('newPassword')}
            />
            <div className={`strength s${score}`}>
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="text-xs" style={{ marginTop: 4, color: STRENGTH_COLORS[score] }}>
              {newPassword ? t(`auth.strength.${STRENGTH_KEYS[score]}`) : '—'}
            </div>
          </div>

          <div style={{ marginBottom: 20 }}>
            <div className="field-label">{t('common.label.confirm_password')}</div>
            <PasswordField
              id="cp-confirm"
              hasError={!!errors.confirmPassword}
              autoComplete="new-password"
              registration={register('confirmPassword')}
            />
            <div
              className="text-xs"
              style={{
                marginTop: 4,
                color: !confirmPassword
                  ? 'var(--muted-2)'
                  : confirmPassword === newPassword
                    ? 'var(--success)'
                    : 'var(--danger)',
              }}
            >
              {!confirmPassword
                ? '—'
                : confirmPassword === newPassword
                  ? `✓ ${t('auth.match.ok')}`
                  : `✕ ${t('auth.match.no')}`}
            </div>
          </div>

          <button type="submit" className="btn-primary" disabled={changeMut.isPending}>
            {t('auth.change_password_submit')}
            {changeMut.isPending && (
              <svg className="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            )}
          </button>

          {errors.confirmPassword?.message === 'auth.password_mismatch' && (
            <p className="text-sm" style={{ marginTop: 12, color: 'var(--danger)' }}>
              {t('auth.password_mismatch')}
            </p>
          )}
          {submitError && (
            <p className="text-sm text-red-600" style={{ marginTop: 12, color: 'var(--danger)' }}>
              {submitError}
            </p>
          )}
        </form>
      </div>
    </AuthShell>
  );
}
