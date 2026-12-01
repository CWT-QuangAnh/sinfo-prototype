import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { iqcKeys } from './lots';

export type FileStatus = 'PRESENT' | 'MISSING' | 'UNREACHABLE';

export interface LotRef {
  id: number;
  reportNo: string | null;
}

export interface ToleranceMismatch {
  drawingDimId: number;
  dimensionCode: string;
  fileMin: number;
  fileMax: number;
  masterMin: number | null;
  masterMax: number | null;
  affectedLots: number;
}

export interface SourceCheck {
  sourceFilePath: string | null;
  fileStatus: FileStatus;
  lotsInFile: LotRef[];
  toleranceMismatches: ToleranceMismatch[];
  /** Attachments (Đối sách uploads) across every lot of the file — the backend refuses a prune while any exist. */
  attachmentCount: number;
}

export interface SyncResult {
  reingested: number;
  failed: { lotId: number; reportNo: string | null; message: string }[];
}

/** On-demand source check — fetched only when the user presses "Cập nhật lại", so opening a phiếu never
 *  touches a possibly slow/offline file share. */
export const fetchIqcLotSourceCheck = (id: number) =>
  apiClient.get<Envelope<SourceCheck>>(`/iqc/lots/${id}/source-check`).then((r) => unwrap(r.data));

/** Every IQC read (lot detail, lists, wall tiles, SPC) may change after these actions. */
function useInvalidateIqc() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['iqc'] });
}

export const useReingestLot = (id: number) => {
  const invalidate = useInvalidateIqc();
  return useMutation({
    mutationFn: () =>
      apiClient.post<Envelope<{ lotId: number }>>(`/iqc/lots/${id}/reingest`).then((r) => unwrap(r.data)),
    onSuccess: invalidate,
  });
};

export const usePruneLotSource = (id: number) => {
  const qc = useQueryClient();
  const invalidate = useInvalidateIqc();
  return useMutation({
    mutationFn: () =>
      apiClient.delete<Envelope<{ deletedLots: number }>>(`/iqc/lots/${id}/source`).then((r) => unwrap(r.data)),
    onSuccess: () => {
      // The lot no longer exists: drop its query so the invalidate below can't refetch it into a 404.
      qc.removeQueries({ queryKey: iqcKeys.detail(id) });
      return invalidate();
    },
  });
};

/** Takes the lot id per call: after a re-ingest the lot may have been re-keyed to a new id. */
export const useSyncMaster = () => {
  const invalidate = useInvalidateIqc();
  return useMutation<SyncResult, unknown, { lotId: number; dimId: number }>({
    mutationFn: ({ lotId, dimId }) =>
      apiClient
        .post<Envelope<SyncResult>>(`/iqc/lots/${lotId}/dimensions/${dimId}/sync-master`)
        .then((r) => unwrap(r.data)),
    onSuccess: invalidate,
  });
};
