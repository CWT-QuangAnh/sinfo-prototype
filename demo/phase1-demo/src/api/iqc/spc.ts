import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';

export type SpcResult = {
  n: number;
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  cp: number;
  cpk: number;
  histogram: { lower: number; upper: number; count: number }[];
};

export const useIqcSpc = (lotId: number, dimensionId: number | null) =>
  useQuery({
    queryKey: ['iqc', 'spc', lotId, dimensionId],
    enabled: !!dimensionId,
    queryFn: () =>
      apiClient
        .get<Envelope<SpcResult>>(`/iqc/lots/${lotId}/dimensions/${dimensionId}/spc`)
        .then((r) => unwrap(r.data)),
  });
