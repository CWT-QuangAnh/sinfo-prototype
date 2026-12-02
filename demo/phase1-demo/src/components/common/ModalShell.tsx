import { type ReactNode, useRef } from 'react';
import { useEscapeClose } from '@/hooks/useEscapeClose';
import { useFocusTrap } from '@/hooks/useFocusTrap';

/**
 * Full-screen dark backdrop + centered scrollable panel shared by every modal in the app
 * (detail overlays, master forms, settings, confirm dialogs). Dismisses on Escape and on backdrop
 * click, stops propagation inside the panel so an inner click never closes the modal, moves focus
 * into the panel on open and traps Tab within it. Keeps the `modal-backdrop` / `modal-panel` test
 * ids and the panel ARIA contract intact. `labelledBy` (title element id) and `maxWidth` vary per
 * modal; light callers override `panelClassName` (default dark `panel p-6`); `id` lets e2e specs
 * target the backdrop by selector.
 */
export default function ModalShell({
  onClose,
  labelledBy,
  maxWidth,
  children,
  id,
  panelClassName = 'panel p-6',
}: {
  onClose: () => void;
  labelledBy: string;
  maxWidth: number;
  children: ReactNode;
  id?: string;
  panelClassName?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEscapeClose(onClose);
  useFocusTrap(panelRef);

  return (
    <div
      id={id}
      data-testid="modal-backdrop"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        // A plain dark scrim, NOT backdrop-filter: a viewport-sized blur re-rasterizes on every repaint
        // inside the modal (e.g. a button hover transition), which dropped frames to ~25-280ms. Measured:
        // a solid scrim holds a locked 60fps where the blur spiked the same hover to >30ms. (2026-06-24)
        background: 'rgba(0,0,0,0.72)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        ref={panelRef}
        data-testid="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={panelClassName}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth, width: '90vw', maxHeight: '80vh', overflowY: 'auto' }}
      >
        {children}
      </div>
    </div>
  );
}
