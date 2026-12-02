import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import type { MoldUsageHistory } from './types';
import { isValidId } from '../idGuard';

export const moldUsageKeys = {
  detail: (id: number) => ['mold', 'retired', id, 'usage-history'] as const,
};

/** One retired mold's monthly usage history (delivered pcs + cumulative %-of-lifespan). Lazy per mold —
 *  enabled only once a numeric id is known (the drill-down route param). */
export const useMoldRetiredUsageHistory = (id: number) =>
  useQuery({
    queryKey: moldUsageKeys.detail(id),
    enabled: isValidId(id),
    queryFn: () =>
      apiClient
        .get<Envelope<MoldUsageHistory>>(`/molds/retired/${id}/usage-history`)
        .then((r) => unwrap(r.data)),
  });
