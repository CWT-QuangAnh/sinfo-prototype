import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';

/** Inspection-date window for the SPC charts (ISO `YYYY-MM-DD`). Empty = whole lifecycle (no bound),
 *  matching the IQC SPC range picker (Tất cả / Tháng này / 3·6·12 tháng / Tùy chọn). */
export type OqcSpcRange = { from?: string; to?: string };

/** Resolve a range to the backend query params: explicit from/to win; an empty range = scope=all
 *  (no date bound), so the "Tất cả" preset never falls back to the default current-month window. */
const rangeParams = (range: OqcSpcRange) =>
  range.from || range.to ? { from: range.from, to: range.to } : { scope: 'all' };

/** Pooled SPC capability result over a (component, dimension) within a scope window.
 *  Same shape as the backend iqc.stats.SpcResult (reused by OqcSpcService). */
export type SpcResult = {
  n: number;
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  cp: number | null;
  cpk: number | null;
  histogram: { lower: number; upper: number; count: number }[];
};

/** One SPC-linkable dimension of a component (numeric/toleranced master dims only). */
export type OqcSpcDimension = {
  dimensionId: number;
  dimensionCode: string;
  nominal: number | null;
  toleranceMin: number | null;
  toleranceMax: number | null;
  unit: string | null;
};

/** Per-lot X̄ / Cpk series for the multi-lot control charts. Empty `lots` = honest empty-state (<2 lots). */
export type OqcSpcSeries = {
  lots: { lotNo: string; date: string | null; mean: number; cpk: number | null }[];
  grandMean: number;
  ucl: number;
  lcl: number;
};

/** The "Hạng mục đo" selector source — a component's SPC-linkable dimensions. */
export const useOqcSpcDimensions = (componentId: number | null) =>
  useQuery({
    queryKey: ['oqc', 'spc', 'dims', componentId],
    enabled: !!componentId,
    queryFn: () =>
      apiClient
        .get<Envelope<OqcSpcDimension[]>>(`/oqc/components/${componentId}/dimensions`)
        .then((r) => unwrap(r.data)),
  });

/** Pooled histogram + Cp/Cpk/mean/σ for one (component, dimension) within the date window. */
export const useOqcSpc = (componentId: number | null, dimensionId: number | null, range: OqcSpcRange) =>
  useQuery({
    queryKey: ['oqc', 'spc', componentId, dimensionId, range.from ?? null, range.to ?? null],
    enabled: !!componentId && !!dimensionId,
    queryFn: () =>
      apiClient
        .get<Envelope<SpcResult>>(`/oqc/components/${componentId}/dimensions/${dimensionId}/spc`, {
          params: rangeParams(range),
        })
        .then((r) => unwrap(r.data)),
  });

/** Per-lot X̄ / Cpk series (for the control charts) over the same date window. */
export const useOqcSpcSeries = (componentId: number | null, dimensionId: number | null, range: OqcSpcRange) =>
  useQuery({
    queryKey: ['oqc', 'spc', 'series', componentId, dimensionId, range.from ?? null, range.to ?? null],
    enabled: !!componentId && !!dimensionId,
    queryFn: () =>
      apiClient
        .get<Envelope<OqcSpcSeries>>(`/oqc/components/${componentId}/dimensions/${dimensionId}/spc/series`, {
          params: rangeParams(range),
        })
        .then((r) => unwrap(r.data)),
  });
