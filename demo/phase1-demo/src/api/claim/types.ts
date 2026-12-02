// Mirrors backend ClaimSummaryDto / ComplaintRowDto exactly.
import type { ComparisonOp } from '@/api/settings/operator';

export type ClaimCategory = 'CLAIM' | 'QUALITY_INFO' | 'COOPERATION';
export type ClaimStatus = 'DAT' | 'TOI_HAN' | 'VUOT';

export interface ClaimCategorySummary {
  category: ClaimCategory;
  yearCount: number;
  targetText: string | null;
  targetValue: number | null;
  operator: ComparisonOp;
  status: ClaimStatus | null;
}

export interface ClaimActiveCustomer {
  name: string;
  category: ClaimCategory;
  count: number;
}

export interface ClaimSummary {
  year: number;
  totalYear: number;
  monthCount: number;
  categories: ClaimCategorySummary[];
  activeCustomers: ClaimActiveCustomer[];
}

export interface ComplaintRow {
  id: number;
  stt: number | null;
  productCode: string | null;
  customerPartCode: string | null;
  defectName: string | null;
  customerName: string | null;
  /** Master customer code resolved from the customer FK (null when the row has no customer). The
   *  customer filter keys off this — the verbatim customerName above is the table display. */
  customerCode: string | null;
  occurredDate: string | null; // ISO date
  lotNo: string | null;
  rateText: string | null;
  rateNum: number | null;
  rateDen: number | null;
  category: ClaimCategory;
  occurrenceCount: number;
  totalMonth: number | null;
  totalYear: number | null;
}
