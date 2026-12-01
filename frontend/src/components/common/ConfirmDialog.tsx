import { type ReactNode } from 'react';
import ModalShell from '@/components/common/ModalShell';

/**
 * Styled destructive-confirm dialog shared by every "are you sure?" gate (account/recipient delete,
 * logout, master-row delete, attachment delete). Replaces both the hand-rolled logout-styled overlays
 * and the native `window.confirm()` calls so confirmations are consistent, i18n-driven, focus-trapped,
 * and e2e-targetable. Built on ModalShell so it inherits Escape / backdrop / ARIA / focus-trap.
 *
 * `idPrefix` derives the e2e selectors (`<prefix>-modal` backdrop, `-cancel`, `-confirm`, `-error`).
 * `variant` swaps the skin: dark (design-system `panel` + `.btn`, default) for the dark settings/detail
 * screens, light (white panel + Tailwind buttons) for the light master pages.
 */
const DEFAULT_ICON = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2">
    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
  </svg>
);

export interface ConfirmDialogProps {
  /** Derives the backdrop/button/error e2e ids (`<idPrefix>-modal`, `-cancel`, `-confirm`, `-error`). */
  idPrefix: string;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** Disables confirm while the destructive mutation runs (prevents a double-submit). */
  loading?: boolean;
  /** Localized backend error to keep the dialog open on a failed action. */
  error?: string | null;
  /** Defaults to a trash icon; pass a custom icon for non-delete confirms (e.g. logout). */
  icon?: ReactNode;
  variant?: 'dark' | 'light';
}

export default function ConfirmDialog({
  idPrefix,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onCancel,
  onConfirm,
  loading = false,
  error,
  icon,
  variant = 'dark',
}: ConfirmDialogProps) {
  const light = variant === 'light';
  const panelClassName = light ? 'bg-white p-6 rounded' : 'panel p-6';
  const titleColor = light ? '#0F172A' : 'var(--text)';
  const bodyColor = light ? '#475569' : 'var(--muted)';
  const cancelClass = light ? 'px-4 py-1 border rounded' : 'btn btn-ghost';
  const confirmClass = light ? 'px-4 py-1 bg-red-600 text-white rounded font-semibold' : 'btn';
  const confirmStyle = light ? undefined : { background: 'var(--danger)', color: 'white', fontWeight: 600 };

  return (
    <ModalShell
      onClose={onCancel}
      labelledBy={`${idPrefix}-title`}
      maxWidth={420}
      id={`${idPrefix}-modal`}
      panelClassName={panelClassName}
    >
      <div className="flex items-start gap-4">
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            background: 'rgba(239,68,68,0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid rgba(239,68,68,0.35)',
            flexShrink: 0,
          }}
        >
          {icon ?? DEFAULT_ICON}
        </div>
        <div className="flex-1">
          <h3 id={`${idPrefix}-title`} className="text-lg font-bold" style={{ color: titleColor }}>
            {title}
          </h3>
          <p className="text-sm mt-1.5" style={{ color: bodyColor }}>
            {body}
          </p>
        </div>
      </div>
      {error && (
        <div className="help mt-3" id={`${idPrefix}-error`} style={{ color: 'var(--danger)' }}>
          {error}
        </div>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className={cancelClass} id={`${idPrefix}-cancel`} onClick={onCancel}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={confirmClass}
          id={`${idPrefix}-confirm`}
          disabled={loading}
          style={confirmStyle}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
