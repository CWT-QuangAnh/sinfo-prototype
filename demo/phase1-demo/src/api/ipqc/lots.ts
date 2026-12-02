import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import {
  IpqcLotDetail,
  IpqcLotFilter,
  IpqcLotSummary,
  IpqcMachine,
  IpqcMachineSummary,
  IpqcSkuOption,
  IpqcSpcResponse,
  IpqcSummary,
} from './types';
import { wallQueryFast } from '../wallQuery';
import { isValidId } from '../idGuard';

export const ipqcKeys = {
  all: ['ipqc', 'lots'] as const,
  list: (page: number, size: number, f: IpqcLotFilter) =>
    [...ipqcKeys.all, 'list', { page, size, ...f }] as const,
  detail: (id: number) => [...ipqcKeys.all, 'detail', id] as const,
  summary: (month?: string) => ['ipqc', 'summary', month ?? 'current'] as const,
  machineSummary: (machine: IpqcMachine, month: string) =>
    ['ipqc', 'summary', 'machine', machine, month] as const,
  spc: (lot: number, item: number, range: { from: string; to: string } | null) =>
    ['ipqc', 'spc', lot, item, range ? `${range.from}:${range.to}` : 'lot'] as const,
  skus: (machine: IpqcMachine) => ['ipqc', 'skus', machine] as const,
};

export const useIpqcLots = (page: number, size: number, filter: IpqcLotFilter) =>
  useQuery({
    queryKey: ipqcKeys.list(page, size, filter),
    queryFn: () =>
      apiClient
        .get<Envelope<IpqcLotSummary[]>>('/ipqc/lots', { params: { page, size, ...filter } })
        .then((r) => unwrapPage(r.data)),
  });

export const useIpqcLotDetail = (id: number) =>
  useQuery({
    queryKey: ipqcKeys.detail(id),
    queryFn: () =>
      apiClient.get<Envelope<IpqcLotDetail>>(`/ipqc/lots/${id}`).then((r) => unwrap(r.data)),
    enabled: isValidId(id),
  });

export const useIpqcItemSpc = (
  lot: number,
  item: number | null,
  range: { from: string; to: string } | null,
  bins = 9,
) =>
  useQuery({
    queryKey: ipqcKeys.spc(lot, item ?? -1, range),
    enabled: item != null,
    queryFn: () =>
      apiClient
        .get<Envelope<IpqcSpcResponse>>(`/ipqc/lots/${lot}/items/${item}/spc`, {
          params: { bins, ...(range ? { from: range.from, to: range.to } : {}) },
        })
        .then((r) => unwrap(r.data)),
  });

/** Distinct drawing codes (+ model) for a machine — populates the "Mã bản vẽ" filter dropdown. */
export const useIpqcSkus = (machine: IpqcMachine) =>
  useQuery({
    queryKey: ipqcKeys.skus(machine),
    queryFn: () =>
      apiClient
        .get<Envelope<IpqcSkuOption[]>>('/ipqc/skus', { params: { machine } })
        .then((r) => unwrap(r.data)),
  });

/**
 * The /ipqc KPI strip for the active machine tab + month. Machine and month are BOTH in the query
 * key — they are the only inputs, and dropping either would leave the cards showing the previous
 * tab's numbers above the new tab's rows.
 */
export const useIpqcMachineSummary = (machine: IpqcMachine, month: string) =>
  useQuery({
    queryKey: ipqcKeys.machineSummary(machine, month),
    queryFn: () =>
      apiClient
        .get<Envelope<IpqcMachineSummary>>('/ipqc/summary', { params: { machine, month } })
        .then((r) => unwrap(r.data)),
  });

/** Wall tile + /ipqc KPI. Auto-refreshes at the Wall fast cadence. */
export const useIpqcSummary = (month?: string) =>
  wallQueryFast<IpqcSummary>(ipqcKeys.summary(month), '/dashboard/ipqc/summary', month ? { month } : {});
