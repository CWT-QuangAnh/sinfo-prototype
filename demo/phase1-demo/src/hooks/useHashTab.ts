import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Hash-driven active-tab state for the overview screens (IQC + OQC). The URL hash (e.g. `#spc`)
 * selects the active tab; an unknown or empty hash falls back to `defaultTab`. Selecting the default
 * tab clears the hash, any other tab sets `#<key>`. Navigation uses `replace: false` so a tab switch
 * is a real history entry, and PRESERVES the current search string so URL-backed pane state (the list's
 * month/filter/page, SPC's deep-link params) survives toggling tabs. Extracted from IqcOverviewPage /
 * OqcOverviewPage, which inlined identical `tabFromHash` + `selectTab` logic.
 */
export function useHashTab<T extends string>(
  allTabs: readonly T[],
  defaultTab: T,
): { tab: T; selectTab: (key: T) => void } {
  const location = useLocation();
  const navigate = useNavigate();
  const key = location.hash.replace(/^#/, '') as T;
  const tab = allTabs.includes(key) ? key : defaultTab;
  const selectTab = (k: T) =>
    navigate(
      { search: location.search, hash: k === defaultTab ? '' : `#${k}` },
      { replace: false },
    );
  return { tab, selectTab };
}
