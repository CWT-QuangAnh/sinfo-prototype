import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrapPage } from '../envelope';

/** One row of the "Danh sách lô về" arrival list (GET /api/iqc/arrivals). */
export type IqcArrival = {
  stt: number;
  idLo: string | null;
  receivedAt: string | null;
  componentCode: string | null;
  description: string | null;
  supplierName: string | null;
  supplierCode: string | null;
  qty: number | null;
  quality: 'OK' | 'NG' | null;
  idNo: string | null;
  linked: boolean;
  /** PK of the matched measured lot when linked → /iqc/phieu/:id (resolves by PK). Null otherwise. */
  iqcLotId: number | null;
};

export type IqcArrivalResult = 'ok' | 'ng';

export type IqcArrivalFilter = {
  month?: string; // "2026-05"
  supplierId?: number;
  componentId?: number;
  result?: IqcArrivalResult;
};

export const arrivalKeys = {
  all: ['iqc', 'arrivals'] as const,
  list: (page: number, size: number, f: IqcArrivalFilter) =>
    [...arrivalKeys.all, 'list', { page, size, ...f }] as const,
};

export const useIqcArrivals = (page: number, size: number, filter: IqcArrivalFilter) =>
  useQuery({
    queryKey: arrivalKeys.list(page, size, filter),
    queryFn: () =>
      apiClient
        .get<Envelope<IqcArrival[]>>('/iqc/arrivals', { params: { page, size, ...filter } })
        .then((r) => unwrapPage(r.data)),
  });
