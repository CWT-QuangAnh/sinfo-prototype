import { useState } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';

/** Eye icon — matches the stroke SVG used throughout mockup/login.html. */
function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/**
 * Password input with the mockup's inline show/hide eye toggle. Spreads a react-hook-form
 * registration onto the native input so validation + the DOM `name` stay owned by the form.
 */
export default function PasswordField({
  id,
  placeholder = '••••••••',
  hasError = false,
  autoComplete = 'current-password',
  registration,
}: {
  id: string;
  placeholder?: string;
  hasError?: boolean;
  autoComplete?: string;
  registration: UseFormRegisterReturn;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="field-with-icon">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        placeholder={placeholder}
        className={`input${hasError ? ' error' : ''}`}
        autoComplete={autoComplete}
        {...registration}
      />
      <button
        type="button"
        className="toggle-eye"
        onClick={() => setShow((s) => !s)}
        aria-label="Hiện/ẩn mật khẩu"
      >
        <EyeIcon />
      </button>
    </div>
  );
}
