import type { BtclSummary } from './types';
import { wallQuerySlow } from '../wallQuery';

export const btclKeys = {
  summary: ['btcl', 'summary'] as const,
  list: (type?: string, supplier?: string, category?: string, search?: string) =>
    ['btcl', 'list', { type, supplier, category, search }] as const,
};

/** Wall tile + /btcl gauge. Auto-refreshes at the Wall slow cadence. */
export const useBtclSummary = () =>
  wallQuerySlow<BtclSummary>(btclKeys.summary, '/dashboard/btcl/summary');
