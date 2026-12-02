import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { OqcLotCard, OqcLotDetail, OqcLotFilter, OqcLotSummary, OqcSummary } from './types';
import { wallQueryFast } from '../wallQuery';
import { isValidId } from '../idGuard';

export const oqcKeys = {
  all: ['oqc', 'lots'] as const,
  list: (page: number, size: number, f: OqcLotFilter) =>
    [...oqcKeys.all, 'list', { page, size, ...f }] as const,
  detail: (id: number) => [...oqcKeys.all, 'detail', id] as const,
  summary: (month?: string) => ['oqc', 'summary', month ?? 'current'] as const,
  lotCards: (limit: number) => ['oqc', 'lot-cards', limit] as const,
};

/** Danh sách đo — paginated OQC lots. Mirrors useIqcLots; returns Page<OqcLotSummary> ({ items, meta }). */
export const useOqcLots = (page: number, size: number, filter: OqcLotFilter = {}) =>
  useQuery({
    queryKey: oqcKeys.list(page, size, filter),
    queryFn: () =>
      apiClient
        .get<Envelope<OqcLotSummary[]>>('/oqc/lots', { params: { page, size, ...filter } })
        .then((r) => unwrapPage(r.data)),
  });

export const useOqcLotDetail = (id: number) =>
  useQuery({
    queryKey: oqcKeys.detail(id),
    queryFn: () =>
      apiClient.get<Envelope<OqcLotDetail>>(`/oqc/lots/${id}`).then((r) => unwrap(r.data)),
    enabled: isValidId(id),
  });

/** Monthly OQC summary for the overview KPI strip + Wall. Auto-refreshes at the Wall fast cadence. */
export const useOqcSummary = (month?: string) =>
  wallQueryFast<OqcSummary>(oqcKeys.summary(month), '/dashboard/oqc/summary', month ? { month } : {});

/** Wall tile "mã đang đo" cards. Auto-refreshes at the Wall fast cadence. */
export const useOqcLotCards = (limit = 5) =>
  wallQueryFast<OqcLotCard[]>(oqcKeys.lotCards(limit), '/dashboard/oqc/lot-cards', { limit });
