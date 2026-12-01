import { IqcLotStatus } from '@/api/iqc/types';
import { LOT_STATUS_CHIP } from '@/components/common/lotChip';

/**
 * Lot status pill. Uses the dark `.chip` family (iqc.css) — the IQC pages render inside `.iqc-screen`,
 * matching mockup/detail-iqc.html. The status → colour map is shared (see lotChip.ts).
 */
export default function IqcStatusChip({ status }: { status: IqcLotStatus }) {
  return <span className={`chip ${LOT_STATUS_CHIP[status]}`}>{status}</span>;
}
