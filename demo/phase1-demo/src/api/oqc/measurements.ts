import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { LIVE_FEED_STALE_MS, LIVE_FEED_INTERVAL_MS } from '@/features/wall/wallRefresh';

/** One row of the live "Đo mới nhất" feed. Mirrors the backend OqcRecentMeasurementDto.
 *  inspectionDate is date-only (OQC has no per-measurement timestamp). */
export type OqcRecentMeasurement = {
  /** Lot id for the "Thao tác" link → /oqc/phieu/:id. */
  oqcLotId: number | null;
  /** Component PK + drawing-dimension PK for the SPC deep-link (spcComponent / spcDim). */
  componentId: number | null;
  drawingDimId: number | null;
  dimensionCode: string;
  componentCode: string | null;
  customerCode: string | null;
  lotNo: string | null;
  value: number;
  /** Spec nominal + absolute LSL/USL bounds → the "nominal ±tol" range line under the item. Null
   *  for visual/attribute dimensions with no numeric spec (the range line is then omitted). */
  nominal: number | null;
  toleranceMin: number | null;
  toleranceMax: number | null;
  verdictSymbol: string | null;
  inspectionDate: string;
};

/** Live recent OQC measurements feed. Polls every 10s ("cập nhật liên tục"). */
export const useOqcRecentMeasurements = (limit = 30) =>
  useQuery({
    queryKey: ['oqc', 'recent', limit],
    staleTime: LIVE_FEED_STALE_MS,
    refetchInterval: LIVE_FEED_INTERVAL_MS,
    queryFn: () =>
      apiClient
        .get<Envelope<OqcRecentMeasurement[]>>('/oqc/recent-measurements', { params: { limit } })
        .then((r) => unwrap(r.data)),
  });
