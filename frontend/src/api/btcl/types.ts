// Mirrors backend BtclSummaryDto / BtclIncidentRowDto exactly.
export type BtclType = 'BTCL' | 'TTCL';
export type BtclCategory = 'LINH_KIEN' | 'THIET_KE' | 'SAN_XUAT';

export interface BtclIncidentRow {
  id: number;
  type: BtclType;
  occurredOn: string | null;
  partCode: string | null;
  partName: string | null;
  defectName: string | null;
  supplierName: string | null;
  supplierCode: string | null;
  category: BtclCategory | null;
  rateText: string | null;
  evaluation: string | null;
  origin: string | null;
  lotNoRaw: string | null;
  occurrenceCount: number | null;
}

export interface BtclCategoryRow {
  category: BtclCategory;
  btcl: number;
  ttcl: number;
}

export interface BtclSummary {
  ratio: number;
  rows: BtclCategoryRow[];
  total: { btcl: number; ttcl: number };
}
