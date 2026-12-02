import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap, unwrapPage } from '../envelope';
import { isValidId } from '../idGuard';

export interface InitialEvalSummary {
  id: number;
  supplierName: string;
  supplierCode: string | null;
  drawingNo: string;
  partName: string | null;
  rev: string | null;
  inspectionDate: string | null;
  overallVerdict: string | null;
}

export interface EvalCavity {
  cavityLabel: string | null;
  cavityNo: number | null;
  samples: (number | null)[];
  verdictSymbol: string | null;
}

export interface EvalItem {
  no: number | null;
  specNominal: string | null;
  toleranceRaw: string | null;
  tool: string | null;
  specUpper: string | null;
  specLower: string | null;
  limitUpper: string | null;
  limitLower: string | null;
  cavities: EvalCavity[];
}

export interface InitialEvalDetail extends InitialEvalSummary {
  classification: string | null;
  productionMethod: string | null;
  measureTemp: string | null;
  inspector: string | null;
  approver: string | null;
  items: EvalItem[];
}

export const initialEvalKeys = {
  all: ['iqc', 'initial-eval'] as const,
  list: (supplierId: number | undefined, component: string, page: number, size: number) =>
    [...initialEvalKeys.all, 'list', { supplierId, component, page, size }] as const,
  detail: (id: number) => [...initialEvalKeys.all, 'detail', id] as const,
};

export const useInitialEvalList = (supplierId: number | undefined, component: string, page: number, size: number) =>
  useQuery({
    queryKey: initialEvalKeys.list(supplierId, component, page, size),
    queryFn: () =>
      apiClient
        .get<Envelope<InitialEvalSummary[]>>('/iqc/initial-evaluations', {
          params: { supplierId: supplierId ?? undefined, component: component || undefined, page, size },
        })
        .then((r) => unwrapPage(r.data)),
  });

export const useInitialEvalDetail = (id: number) =>
  useQuery({
    queryKey: initialEvalKeys.detail(id),
    queryFn: () =>
      apiClient
        .get<Envelope<InitialEvalDetail>>(`/iqc/initial-evaluations/${id}`)
        .then((r) => unwrap(r.data)),
    enabled: isValidId(id),
  });
