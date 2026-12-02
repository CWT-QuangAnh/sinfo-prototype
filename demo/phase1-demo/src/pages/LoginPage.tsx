import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { useNavigate, Navigate, useSearchParams } from 'react-router-dom';
import { useLoginMutation } from '@/api/auth';
import { useAuthStore } from '@/store/auth';
import { ApiErrorObject } from '@/api/envelope';
import AuthShell from '@/components/auth/AuthShell';
import PasswordField from '@/components/auth/PasswordField';

// The login identifier may be EITHER an email or a username — the backend resolves it against
// username OR email (findByUsernameOrEmailIgnoreCase), so the form must not force email format
// (that blocked username-only accounts from ever logging in). The field key stays `username`
// because that is the API/wire contract (POST /auth/login {username,password}) and the E2E
// selector (input[name=username]). The password is only checked for presence — no length rule at
// login (that is enforced when the account is created); the server matches it against the hash.
const schema = z.object({
  username: z.string().min(3).max(200),
  password: z.string().min(1),
});

type FormData = z.infer<typeof schema>;

export default function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  // BẢN DEMO: ?next=/p2 → đăng nhập xong quay lại màn Phase 2 (đổi người dùng khi demo duyệt phiếu).
  const [params] = useSearchParams();
  const next = params.get('next')?.startsWith('/') ? params.get('next')! : '/';
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });
  const loginMut = useLoginMutation();
  const setAccessToken = useAuthStore((s) => s.setAccessToken);
  const setUser = useAuthStore((s) => s.setUser);
  const accessToken = useAuthStore((s) => s.accessToken);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Already authenticated: go straight to the dashboard.
  if (accessToken) {
    return <Navigate to={next} replace />;
  }

  const onSubmit = async (data: FormData) => {
    setSubmitError(null);
    try {
      const result = await loginMut.mutateAsync(data);
      setAccessToken(result.accessToken);
      setUser(result.user);
      i18n.changeLanguage(result.user.locale);
      navigate(next);
    } catch (err) {
      if (err instanceof ApiErrorObject) setSubmitError(err.message);
    }
  };

  return (
    <AuthShell>
      <div className="card">
        <div className="corner-accent tl" />
        <div className="corner-accent br" />

        <div style={{ marginBottom: 24 }}>
          <h1 className="text-xl font-bold" style={{ color: 'var(--accent-2)' }}>
            {t('auth.login.title')}
          </h1>
          <div className="text-sm" style={{ color: 'var(--muted)', marginTop: 4 }}>
            {t('auth.login.subtitle')}
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} autoComplete="on" noValidate>
          <div style={{ marginBottom: 16 }}>
            <div className="field-label">{t('auth.login.identifier')}</div>
            <input
              className={`input numeric${errors.username ? ' error' : ''}`}
              type="text"
              autoComplete="username"
              placeholder={t('auth.login.identifier_placeholder')}
              {...register('username')}
            />
          </div>

          <div style={{ marginBottom: 12 }}>
            <div
              className="flex items-center justify-between"
              style={{ marginBottom: 6 }}
            >
              <div className="field-label" style={{ marginBottom: 0 }}>
                {t('common.label.password')}
              </div>
              {/* <button
                type="button"
                className="btn-link"
                disabled
                title={t('auth.login.forgot_hint')}
              >
                {t('auth.login.forgot')}
              </button> */}
            </div>
            <PasswordField id="login-pass" hasError={!!errors.password} registration={register('password')} />
          </div>

          <button
            type="submit"
            className="btn-primary"
            style={{ marginTop: 4 }}
            disabled={loginMut.isPending}
          >
            {t('auth.login.submit')}
            {loginMut.isPending ? (
              <svg className="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            )}
          </button>

          {submitError && (
            <p className="text-sm text-red-600" style={{ marginTop: 12, color: 'var(--danger)' }}>
              {submitError}
            </p>
          )}
        </form>

        <div
          className="text-center text-xs"
          style={{
            marginTop: 24,
            paddingTop: 20,
            color: 'var(--muted-2)',
            borderTop: '1px solid rgba(148,163,184,0.1)',
          }}
        >
          {t('auth.login.footer')}
        </div>
      </div>
    </AuthShell>
  );
}
