import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { Side } from './pair';

/** One lot's capability roll-up for a dimension (backend-computed via SpcStats). */
export type SpcTrendPoint = {
  lotNo: string;
  date: string | null;
  n: number;
  mean: number;
  cpk: number | null;
};

/** Aggregate capability + histogram over every sample in range (backend-computed). */
export type SpcOverall = {
  n: number;
  mean: number;
  stdDev: number;
  cp: number | null;
  cpk: number | null;
  histogram: { lower: number; upper: number; count: number }[];
};

export type SpcTrend = {
  componentCode: string | null;
  dimensionCode: string;
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  unit: string | null;
  /** True when the plotted lots were not all graded by the same tolerance window — the Cpk line then
   *  spans more than one spec and `lsl`/`usl` describe only the newest lots. */
  specVaries: boolean;
  points: SpcTrendPoint[];
  overall: SpcOverall;
};

/** Optional inspection-date range (ISO `YYYY-MM-DD`) to chart a specific period. */
export type SpcTrendRange = { from?: string; to?: string };

/**
 * Query key for the cross-lot SPC trend. `side` (pair positions) and `cav` (SPC "CAV" filter) are
 * both part of the key — a shared cache would otherwise surface capability/histogram for the wrong
 * side/cavity. `cav === null` = all cavities.
 */
export const iqcSpcTrendKey = (
  componentId: number | null,
  dimensionId: number | null,
  lotCount: number,
  range: SpcTrendRange,
  side: Side,
  cav: number | null,
) =>
  ['iqc', 'spc-trend', componentId, dimensionId, lotCount, range.from ?? null, range.to ?? null, side, cav ?? null] as const;

/**
 * Cross-lot SPC trend (per-lot mean + Cpk over the dimension's history) for the X̄-chart and
 * Cpk-over-time chart. Keyed by component + dimension (+ range + cav); `lotCount` caps how many recent
 * lots within the range load. Pass `range` to view a chosen window, `cav` to narrow to one cavity.
 */
export const useIqcSpcTrend = (
  componentId: number | null,
  dimensionId: number | null,
  lotCount = 30,
  range: SpcTrendRange = {},
  side: Side = 'max',
  cav: number | null = null,
) =>
  useQuery({
    queryKey: iqcSpcTrendKey(componentId, dimensionId, lotCount, range, side, cav),
    enabled: !!componentId && !!dimensionId,
    queryFn: () =>
      apiClient
        .get<Envelope<SpcTrend>>('/iqc/spc-trend', {
          params: { componentId, dimensionId, lotCount, from: range.from, to: range.to, side, cav: cav ?? undefined },
        })
        .then((r) => unwrap(r.data)),
  });
