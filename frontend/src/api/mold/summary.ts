import type { MoldSummary } from './types';
import { wallQuerySlow } from '../wallQuery';

export const moldKeys = {
  summary: ['mold', 'summary'] as const,
  list: (page: number, size: number) => ['mold', 'list', { page, size }] as const,
};

/** Wall tile + /mold KPI. Auto-refreshes at the Wall slow cadence. */
export const useMoldLifecycle = () =>
  wallQuerySlow<MoldSummary>(moldKeys.summary, '/dashboard/molds/lifecycle');
