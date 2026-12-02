import { useEffect } from 'react';

/**
 * Snap a data-derived filter back to its sentinel ('all' by default) when the selected value is no
 * longer one of the valid option values — e.g. a deep-linked / previously-selected customer,
 * supplier or component that vanished from the dataset after a refetch or live poll. Without this,
 * a controlled <select> / <SearchableSelect> renders blank while the table silently filters to zero
 * rows, with no visible cause.
 *
 * `validValues` must be ONLY the data-derived values (it must NOT contain the sentinel). While it is
 * empty the hook does nothing: an empty set means the data has not loaded yet, so resetting then
 * would destroy a still-valid deep-link before its option appears. The reset fires only once real
 * options exist and the current value is absent from them.
 */
export function useResetWhenOutOfOptions(
  value: string,
  validValues: readonly string[],
  onReset: () => void,
  sentinel: string = 'all',
): void {
  useEffect(() => {
    if (value !== sentinel && validValues.length > 0 && !validValues.includes(value)) {
      onReset();
    }
  }, [value, validValues, onReset, sentinel]);
}
