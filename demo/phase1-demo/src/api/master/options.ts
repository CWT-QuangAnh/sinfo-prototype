import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrapPage } from '../envelope';

/**
 * Shared FK-select lookup for the master entities. Every "<entity>Options" hook repeated the same
 * shape: cache key `[...<entity>Keys.all, 'options']`, one large page of ACTIVE rows, returning just
 * the items array. This helper captures that; each entity hook passes its own key root + URL so cache
 * keys stay distinct. The per-entity hook names (e.g. the plural `useComponentsOptions`) are kept
 * stable because masterPages.smoke.test.tsx mocks them by name.
 */
export function useMasterOptions<T>(allKey: readonly unknown[], url: string) {
  return useQuery({
    queryKey: [...allKey, 'options'],
    queryFn: () =>
      apiClient
        .get<Envelope<T[]>>(url, { params: { page: 0, size: 500, status: 'ACTIVE' } })
        .then((r) => unwrapPage(r.data).items),
  });
}
