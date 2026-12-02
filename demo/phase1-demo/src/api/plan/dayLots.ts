import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrap } from '@/api/envelope';
import type { Envelope } from '@/types/api';
import type { PlanDayLots, PlanVertical } from './types';

/** The lô behind one day cell of the Block-06 table. Fetched on demand (only while the modal is open)
 *  and not polled — the list is read against a fixed past day, so a live cadence buys nothing. */
export const usePlanDayLots = (date: string | null, vertical: PlanVertical | null) =>
  useQuery({
    queryKey: ['plan', 'day-lots', date, vertical] as const,
    enabled: !!date && !!vertical,
    queryFn: () =>
      apiClient
        .get<Envelope<PlanDayLots>>('/dashboard/plan-progress/day-lots', {
          params: { date, vertical: vertical?.toUpperCase() },
        })
        .then((r) => unwrap(r.data)),
  });
