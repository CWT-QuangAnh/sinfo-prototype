import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';

export interface CavDiscrepancyRow {
  iqcLotId: number; // the note's key (stable across re-ingest)
  inspectionDate: string; // 'YYYY-MM-DD' (ngày đo)
  drawingCode: string;
  lotNo: string;
  partName: string;
  supplierName: string;
  supplierCode: string | null;
  totalCav: number;
  cavRange: string;
  measuredCount: number;
  missingCavs: number[];
  note: string | null; // user-entered "lý do thiếu CAV"
}

export interface CavDiscrepancy {
  period: string;
  frozen: boolean;
  missingCodeCount: number;
  missingEventCount: number;
  rows: CavDiscrepancyRow[];
}

export const cavKeys = {
  all: ['iqc', 'cav-discrepancy'] as const,
  month: (month: string) => ['iqc', 'cav-discrepancy', month] as const,
};

export const useCavDiscrepancy = (month: string) =>
  useQuery({
    queryKey: cavKeys.month(month),
    queryFn: () =>
      apiClient
        .get<Envelope<CavDiscrepancy>>(`/iqc/cav-discrepancy?month=${encodeURIComponent(month)}`)
        .then((r) => unwrap(r.data)),
  });

interface CavNote {
  iqcLotId: number;
  note: string | null;
}

/** Save (or, when blank, clear) the "lý do thiếu CAV" note for one event, then refetch the month list
 *  so its Ghi chú column reflects the change immediately. */
export const useSaveCavNote = (month: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ iqcLotId, note }: { iqcLotId: number; note: string }) =>
      apiClient
        .put<Envelope<CavNote>>(`/iqc/cav-discrepancy/${iqcLotId}/note`, { note })
        .then((r) => unwrap(r.data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: cavKeys.month(month) }),
  });
};
