import { useEffect, useRef } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Trap keyboard focus inside an overlay for its lifetime. On mount it moves focus to the first
 * focusable element inside `ref` (or the container itself), keeps Tab / Shift+Tab cycling within
 * the container, and restores focus to the previously focused element on unmount. Extracted so every
 * modal built on ModalShell gets the same a11y behaviour from one place.
 */
export function useFocusTrap(ref: React.RefObject<HTMLElement>): void {
  // Remember what was focused before the modal opened so we can restore it on close.
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;

    const focusables = () => Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));

    const first = focusables()[0];
    if (first) first.focus();
    else container.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && active === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && active === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };

    container.addEventListener('keydown', onKey);
    return () => {
      container.removeEventListener('keydown', onKey);
      previouslyFocused.current?.focus?.();
    };
  }, [ref]);
}
