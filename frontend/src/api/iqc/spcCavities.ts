import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';

export const iqcSpcCavitiesKey = (componentId: number | null) =>
  ['iqc', 'spc-cavities', componentId] as const;

/**
 * Distinct measured cavities (CAV-mode) for a component, ascending — the options for the SPC "CAV"
 * filter. LOTNO-mode components return `[]`, which the pane uses to keep the filter disabled at
 * "Tất cả" (there are no per-cavity series to narrow to).
 */
export const useIqcSpcCavities = (componentId: number | null) =>
  useQuery({
    queryKey: iqcSpcCavitiesKey(componentId),
    enabled: !!componentId,
    queryFn: () =>
      apiClient
        .get<Envelope<number[]>>('/iqc/spc-cavities', { params: { componentId } })
        .then((r) => unwrap(r.data)),
  });
