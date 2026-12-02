import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { IqcLotCard, IqcLotDetail, IqcLotFilter, IqcLotSummary, IqcSummary, RecentDimension } from './types';
import { LIVE_FEED_STALE_MS, LIVE_FEED_INTERVAL_MS } from '@/features/wall/wallRefresh';
import { wallQueryFast } from '../wallQuery';
import { isValidId } from '../idGuard';

export const iqcKeys = {
  all: ['iqc', 'lots'] as const,
  list: (page: number, size: number, f: IqcLotFilter) =>
    [...iqcKeys.all, 'list', { page, size, ...f }] as const,
  detail: (id: number) => [...iqcKeys.all, 'detail', id] as const,
  summary: (month?: string) => ['iqc', 'summary', month ?? 'current'] as const,
  lotCards: (limit: number) => ['iqc', 'lot-cards', limit] as const,
  recent: (limit: number) => ['iqc', 'recent', limit] as const,
};

export const useIqcLots = (page: number, size: number, filter: IqcLotFilter) =>
  useQuery({
    queryKey: iqcKeys.list(page, size, filter),
    queryFn: () =>
      apiClient
        .get<Envelope<IqcLotSummary[]>>('/iqc/lots', { params: { page, size, ...filter } })
        .then((r) => unwrapPage(r.data)),
  });

export const useIqcLotDetail = (id: number) =>
  useQuery({
    queryKey: iqcKeys.detail(id),
    queryFn: () =>
      apiClient.get<Envelope<IqcLotDetail>>(`/iqc/lots/${id}`).then((r) => unwrap(r.data)),
    enabled: isValidId(id),
  });

/** Wall KPI + /iqc summary. Auto-refreshes at the Wall fast cadence. */
export const useIqcSummary = (month?: string) =>
  wallQueryFast<IqcSummary>(iqcKeys.summary(month), '/dashboard/iqc/summary', month ? { month } : {});

/** Wall tile "mã NPL đang đo" cards. Auto-refreshes at the Wall fast cadence. */
export const useIqcLotCards = (limit = 5) =>
  wallQueryFast<IqcLotCard[]>(iqcKeys.lotCards(limit), '/dashboard/iqc/lot-cards', { limit });

/** Live "Đo mới nhất" feed. Polls every 10s, matching OQC (useOqcRecentMeasurements). */
export const useIqcRecentDimensions = (limit = 5) =>
  useQuery({
    queryKey: iqcKeys.recent(limit),
    staleTime: LIVE_FEED_STALE_MS,
    refetchInterval: LIVE_FEED_INTERVAL_MS,
    queryFn: () =>
      apiClient
        .get<Envelope<RecentDimension[]>>('/iqc/recent-dimensions', { params: { limit } })
        .then((r) => unwrap(r.data)),
  });
