import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useChangePasswordMutation } from '@/api/auth';
import { useAuthStore } from '@/store/auth';
import { ApiErrorObject } from '@/api/envelope';

/** Inline change-password form (mockup #password). Validates like the mockup, then calls the real
 * /auth/change-password endpoint; on success it clears the fields and stays on the page. */
export default function PasswordSection() {
  const { t } = useTranslation();
  const email = useAuthStore((s) => s.user?.email ?? '');
  const changeMut = useChangePasswordMutation();
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const submit = async () => {
    if (!oldPw) return setMsg({ text: `✕ ${t('settings.password.err.oldRequired')}`, ok: false });
    if (newPw.length < 6) return setMsg({ text: `✕ ${t('settings.password.err.minLen')}`, ok: false });
    if (newPw !== confirmPw) return setMsg({ text: `✕ ${t('settings.password.err.mismatch')}`, ok: false });
    try {
      await changeMut.mutateAsync({ oldPassword: oldPw, newPassword: newPw, confirmPassword: confirmPw });
      setMsg({ text: `✓ ${t('settings.password.ok')}`, ok: true });
      setOldPw('');
      setNewPw('');
      setConfirmPw('');
    } catch (err) {
      const text = err instanceof ApiErrorObject ? err.message : t('settings.password.err.failed');
      setMsg({ text: `✕ ${text}`, ok: false });
    }
  };

  return (
    <section id="password" className="panel p-6">
      <div className="section-title">{t('settings.password.section')}</div>
      <div className="text-sm mb-4" style={{ color: 'var(--muted)' }}>{t('settings.password.intro')}</div>

      <div className="row">
        <div>
          <div className="label">{t('settings.password.currentAccount')}</div>
          <div className="help">{t('settings.password.currentAccountHelp')}</div>
        </div>
        <input className="input numeric" value={email} disabled style={{ opacity: 0.7 }} />
      </div>
      <div className="row">
        <div>
          <div className="label">{t('settings.password.old')}</div>
          <div className="help">{t('settings.password.oldHelp')}</div>
        </div>
        <input
          className="input"
          type="password"
          placeholder="••••••••"
          id="cp-old"
          value={oldPw}
          onChange={(e) => setOldPw(e.target.value)}
        />
      </div>
      <div className="row">
        <div>
          <div className="label">{t('settings.password.new')}</div>
          <div className="help">{t('settings.password.newHelp')}</div>
        </div>
        <input
          className="input"
          type="password"
          placeholder="••••••••"
          id="cp-new"
          value={newPw}
          onChange={(e) => setNewPw(e.target.value)}
        />
      </div>
      <div className="row">
        <div>
          <div className="label">{t('settings.password.confirm')}</div>
          <div className="help">{t('settings.password.confirmHelp')}</div>
        </div>
        <input
          className="input"
          type="password"
          placeholder="••••••••"
          id="cp-new2"
          value={confirmPw}
          onChange={(e) => setConfirmPw(e.target.value)}
        />
      </div>
      <div className="mt-4 flex items-center gap-2 justify-end">
        <span
          id="cp-msg"
          className="text-sm"
          style={{ color: msg ? (msg.ok ? 'var(--success)' : 'var(--danger)') : 'var(--muted)', marginRight: 'auto' }}
        >
          {msg?.text}
        </span>
        <button className="btn btn-primary" id="cp-submit" disabled={changeMut.isPending} onClick={submit}>
          {t('settings.password.submit')}
        </button>
      </div>
    </section>
  );
}
