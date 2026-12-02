import { useEffect } from 'react';

/**
 * Close an overlay when the user presses Escape. Registers a document-level keydown listener for the
 * component's lifetime and removes it on unmount. Extracted from the detail modals (BTCL / claim /
 * mold) that each inlined this identical effect; the `[onClose]` dependency is preserved verbatim.
 */
export function useEscapeClose(onClose: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
}
