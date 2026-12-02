import { useQuery } from '@tanstack/react-query';
import { apiClient } from './client';
import { Envelope } from '@/types/api';
import { unwrap } from './envelope';
import { WALL_REFRESH_FAST_MS, WALL_REFRESH_SLOW_MS } from '@/features/wall/wallRefresh';

/**
 * Shared wall-tile polling query. Every wall summary/lot-card hook repeated the same useQuery shape:
 * fetch a single-payload envelope, unwrap it, and poll at a tier cadence even in the background. This
 * factory captures that exactly — the caller still owns the query key and request params, so cache
 * identity and the request shape are unchanged. The two exported variants only differ in cadence.
 *
 * NOT for: paginated lists (unwrapPage), detail-by-id hooks, or the live feeds (5s/10s, no background
 * flag) — those keep their own useQuery.
 */
function wallQuery<T>(
  queryKey: readonly unknown[],
  url: string,
  cadenceMs: number,
  params?: Record<string, unknown>,
) {
  return useQuery({
    queryKey,
    queryFn: () =>
      apiClient.get<Envelope<T>>(url, { params }).then((r) => unwrap(r.data)),
    staleTime: cadenceMs,
    refetchInterval: cadenceMs,
    refetchIntervalInBackground: true,
  });
}

/** Fast tier (IQC / OQC / IPQC / ĐKMT) — live in-process data, ~15s. */
export function wallQueryFast<T>(queryKey: readonly unknown[], url: string, params?: Record<string, unknown>) {
  return wallQuery<T>(queryKey, url, WALL_REFRESH_FAST_MS, params);
}

/** Slow tier (Claim / BTCL / Plan / Mold) — slower-moving aggregates, ~60s. */
export function wallQuerySlow<T>(queryKey: readonly unknown[], url: string, params?: Record<string, unknown>) {
  return wallQuery<T>(queryKey, url, WALL_REFRESH_SLOW_MS, params);
}
