import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

const CheckIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
    <path d="M20 6L9 17l-5-5" />
  </svg>
);

interface Props {
  /** Save button label (e.g. "Lưu mục tiêu"). */
  label: ReactNode;
  /** Persist handler; rejecting shows the error message instead of the saved-at toast. */
  onSave: () => Promise<unknown>;
  /** Disable the button while a parent considers the form not-ready (e.g. loading). */
  disabled?: boolean;
  /** data-for hook used by the e2e test to target a specific section's save row. */
  testId: string;
}

/**
 * The mockup's per-section save footer: a right-aligned primary button with a transient
 * "✓ Đã lưu lúc HH:MM:SS" message. Ports the inline script in settings.html, but the save is real.
 */
export default function SectionSave({ label, onSave, disabled, testId }: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [msg, setMsg] = useState<{ text: string; color: string } | null>(null);

  const handle = async () => {
    setSaving(true);
    try {
      await onSave();
      setJustSaved(true);
      setMsg({
        text: `✓ ${t('settings.saved_at', { time: new Date().toLocaleTimeString('vi-VN') })}`,
        color: 'var(--success)',
      });
      window.setTimeout(() => setJustSaved(false), 1600);
    } catch {
      setMsg({ text: `✕ ${t('settings.save_error')}`, color: 'var(--danger)' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="section-actions">
      <span
        className={`save-msg${msg ? ' show' : ''}`}
        data-for={testId}
        style={msg ? { color: msg.color } : undefined}
      >
        {msg?.text}
      </span>
      <button
        className="btn btn-primary section-save"
        data-for={testId}
        disabled={disabled || saving}
        onClick={handle}
      >
        <CheckIcon />
        {justSaved ? t('settings.saved') : label}
      </button>
    </div>
  );
}
