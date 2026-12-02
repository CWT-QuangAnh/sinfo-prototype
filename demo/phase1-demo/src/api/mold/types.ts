// Mirrors backend MoldSummaryDto / MoldRowDto exactly.
export type MoldStatus = 'OK' | 'WARN' | 'EXPIRED' | 'UNTRACKED';

export interface MoldEntry {
  moldCode: string;
  supplier: string | null;      // NCC — supplier_name off the entity (wall tile NCC column)
  supplierCode: string | null;  // NCC code resolved via supplier_id → suppliers.code (name = fallback)
  componentCode: string | null; // always null — raw per-source table, no master join
  targetShots: number | null;   // PCS cap (K); "shots" is a label, the unit is PCS
  currentShots: number | null;  // PCS received (O)
  percent: number | null;       // usage ratio O/K (null for UNTRACKED)
  status: MoldStatus;
}

export interface MoldTopExpiring {
  moldCode: string;
  percent: number | null;
  estimateExpireDate: string | null; // always null — forecast deferred (K7-4)
}

export interface MoldSummary {
  totalActive: number;   // OK count
  totalWarning: number;  // WARN count
  totalExpired: number;  // EXPIRED count (UNTRACKED excluded from all three)
  molds: MoldEntry[];
  topExpiring: MoldTopExpiring[];
}

export interface MoldRow {
  id: number;
  stt: number | null;
  drawingCode: string;
  partName: string | null;
  supplierName: string | null;
  supplierCode: string | null;
  model: string | null;
  cavCount: number | null;
  randCavText: string | null;
  currentShots: number | null; // PCS received (label "Shot hiện tại")
  targetShots: number | null;  // PCS cap (label "Shot Max")
  percent: number | null;
  status: MoldStatus;
  statusText: string | null;
  assetNo: string | null;
  partType: string | null;
}

/** One usage-history point. month is null for the FY2016 annual column. cumulativeRatio is a fraction
 *  (0.601 = 60.1%) and may exceed 1.0 (mold used past its rated life). */
export interface MoldUsagePoint {
  year: number;
  month: number | null;
  deliveredPcs: number | null;
  cumulativeRatio: number | null;
}

/** Usage history for one retired mold: header stats + the ordered monthly series. */
export interface MoldUsageHistory {
  id: number;
  drawingCode: string;
  partName: string | null;
  supplierName: string | null;
  supplierCode: string | null;
  model: string | null;
  assetNo: string | null;
  cavCount: number | null;
  receivedPcs: number | null;
  pcsCap: number | null;
  shotsCap: number | null;
  usageRatio: number | null;
  status: MoldStatus;
  statusText: string | null;
  points: MoldUsagePoint[];
}
