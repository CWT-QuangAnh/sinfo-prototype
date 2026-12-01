import type { DkmtSummary } from './types';
import { wallQueryFast } from '../wallQuery';

export const dkmtKeys = {
  summary: ['dkmt', 'summary'] as const,
};

/** Wall tile (Block 08 ĐKMT). Live sensor data — auto-refreshes at the Wall fast cadence. */
export const useDkmtSummary = () =>
  wallQueryFast<DkmtSummary>(dkmtKeys.summary, '/dashboard/dkmt/summary');
