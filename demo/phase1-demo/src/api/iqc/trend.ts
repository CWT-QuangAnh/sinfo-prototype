import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { Side } from './pair';

/**
 * `lotNo` is the sample's OWN lot number — the one the lot-detail matrix prints in its "LOT NO"
 * column. It is NOT `TrendLot.lotNo`: an IQC lot row is keyed by (mã linh kiện, ngày KT), so its
 * lot number is the joined list of every lot measured that day. Null for OQC (a lot row IS one lot)
 * and for rows ingested before the column existed — fall back to `TrendLot.lotNo` then.
 */
export type TrendCavity = { cavityNo: number; value: number; isOk: boolean; lotNo?: string | null };
export type TrendPoint = { seq: number; cavities: TrendCavity[] };
/** `warn` = this dimension was marked "Sát NG" (△) on this lot — drives the run chart's orange points. */
export type TrendLot = { lotNo: string; date: string; warn?: boolean; points: TrendPoint[] };
export type MeasurementTrend = {
  componentCode: string;
  dimensionCode: string;
  nominal: number;
  toleranceMin: number;
  toleranceMax: number;
  unit: string | null;
  cavityCount: number;
  lots: TrendLot[];
};

/** Optional inspection-date range (ISO `YYYY-MM-DD`) to view samples over a chosen period. */
export type TrendRange = { from?: string; to?: string };

/**
 * Query key for the per-sample measurement trend. `side` (pair positions) and `cav` (SPC "CAV"
 * filter) are both part of the key — a shared cache would otherwise show samples for the wrong
 * side/cavity. `cav === null` = all cavities.
 */
export const iqcTrendKey = (
  componentId: number | null,
  dimensionId: number | null,
  lotCount: number,
  range: TrendRange,
  side: Side,
  cav: number | null,
) =>
  ['iqc', 'trend', componentId, dimensionId, lotCount, range.from ?? null, range.to ?? null, side, cav ?? null] as const;

export const useIqcTrend = (
  componentId: number | null,
  dimensionId: number | null,
  lotCount = 5,
  range: TrendRange = {},
  side: Side = 'max',
  cav: number | null = null,
) =>
  useQuery({
    queryKey: iqcTrendKey(componentId, dimensionId, lotCount, range, side, cav),
    enabled: !!componentId && !!dimensionId,
    queryFn: () =>
      apiClient
        .get<Envelope<MeasurementTrend>>('/iqc/trend', {
          params: { componentId, dimensionId, lotCount, from: range.from, to: range.to, side, cav: cav ?? undefined },
        })
        .then((r) => unwrap(r.data)),
  });
