import type { ClaimSummary } from './types';
import { wallQuerySlow } from '../wallQuery';

export const claimKeys = {
  summary: ['claim', 'summary'] as const,
  list: (page: number, size: number) => ['claim', 'list', { page, size }] as const,
};

/** Wall tile + /claim KPI. Auto-refreshes at the Wall slow cadence. */
export const useClaimSummary = () =>
  wallQuerySlow<ClaimSummary>(claimKeys.summary, '/dashboard/complaints/summary');
