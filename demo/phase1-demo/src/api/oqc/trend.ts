import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { MeasurementTrend } from '@/api/iqc/trend';

// OQC and IQC share the same MeasurementTrendDto (per-lot → per-sample readings), so the X̄ run
// chart can plot one point per MEASUREMENT (like IQC) instead of one aggregate per lot.
export type { MeasurementTrend } from '@/api/iqc/trend';

/** Optional inspection-date window (ISO `YYYY-MM-DD`) — the SPC range picker bounds which lots load. */
export type OqcTrendRange = { from?: string; to?: string };

/** Per-sample measurement trend for a component+dimension over its most recent {@code lotCount} lots
 *  within the optional date window. */
export const useOqcTrend = (
  componentId: number | null,
  dimensionId: number | null,
  range: OqcTrendRange = {},
  lotCount = 30,
) =>
  useQuery({
    queryKey: ['oqc', 'trend', componentId, dimensionId, range.from ?? null, range.to ?? null, lotCount],
    enabled: !!componentId && !!dimensionId,
    queryFn: () =>
      apiClient
        .get<Envelope<MeasurementTrend>>('/oqc/trend', {
          params: { componentId, dimensionId, from: range.from, to: range.to, lotCount },
        })
        .then((r) => unwrap(r.data)),
  });
