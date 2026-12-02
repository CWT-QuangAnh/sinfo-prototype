import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { useQuery } from '@tanstack/react-query';

/** Component option scoped to OQC — only components that have OQC lots (not the master list). */
export type OqcComponentOption = {
  id: number;
  code: string;
  nameVi: string;
  /** Customer's part number (Component.drawingNo, K5) — shown as the SKU sub-line in the feed. */
  customerPartNo: string | null;
  /** Sinfonia's internal part no (OqcLot.partNo, K4, e.g. D02MKT-001) — the code operators
   *  recognise, shown as the label in the mã-linh-kiện selectors (list filter + SPC). */
  partNo: string | null;
};

/**
 * Components that actually have OQC lots, for the OQC component selectors (list filter + SPC pane).
 * Scoped server-side (`GET /oqc/components`) so the OQC dropdowns never list IQC-only components,
 * and the SPC pane defaults to a component that has OQC data → its charts render.
 */
export const useOqcComponentOptions = () =>
  useQuery({
    queryKey: ['oqc', 'components', 'options'],
    queryFn: () =>
      apiClient
        .get<Envelope<OqcComponentOption[]>>('/oqc/components')
        .then((r) => unwrap(r.data)),
  });
