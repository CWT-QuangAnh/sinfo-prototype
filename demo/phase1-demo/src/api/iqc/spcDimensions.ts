import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';

/**
 * One SPC-selectable dimension (position) for a component, aggregated across ALL its lots — not just
 * the newest. `drawingDimId` is a representative version id (the SPC/trend endpoints resolve every
 * version sharing the code). `pair` marks min/max-pair positions (the side toggle appears).
 */
export type SpcDimension = {
  drawingDimId: number;
  dimensionCode: string;
  dimensionName: string | null;
  nominal: number | null;
  toleranceMin: number | null;
  toleranceMax: number | null;
  unit: string | null;
  pair: boolean;
};

export const iqcSpcDimensionsKey = (componentId: number | null) =>
  ['iqc', 'spc-dimensions', componentId] as const;

/**
 * All SPC-selectable dimensions for a component (every position ever measured across its lots). Feeds
 * the "VỊ TRÍ · MỤC ĐO" dropdown, replacing the old newest-lot-only source so the dropdown lists every
 * position related to the mã linh kiện.
 */
export const useIqcSpcDimensions = (componentId: number | null) =>
  useQuery({
    queryKey: iqcSpcDimensionsKey(componentId),
    enabled: !!componentId,
    queryFn: () =>
      apiClient
        .get<Envelope<SpcDimension[]>>('/iqc/spc-dimensions', { params: { componentId } })
        .then((r) => unwrap(r.data)),
  });
