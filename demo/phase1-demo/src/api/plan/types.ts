/** One day of Block-06. statusText/statusTone are LEGACY — the frontend computes status itself from
 *  the numbers (see planStatus.ts), because the backend token is one combined IQC+OQC verdict. */
export type PlanProgressDay = {
  date: string; // ISO "2026-06-13"
  iqcPlan: number;
  iqcDone: number;
  iqcInProgress: number;
  oqcPlan: number;
  oqcDone: number;
  oqcInProgress: number;
  statusTone: string;
  statusText: string;
  iqcNote: string; // "" when the day has no IQC note
  oqcNote: string; // "" when the day has no OQC note
};

export type PlanProgress = { days: PlanProgressDay[] };

/** The two verticals the plan feed tracks. Every status/KPI/drill-down is scoped to one of them.
 *  Lowercase here and uppercased on the wire — the API's `vertical` param is an enum ("IQC"/"OQC"). */
export type PlanVertical = 'iqc' | 'oqc';

/** One lô behind a day cell. The field names are vertical-neutral (see PlanDayLotDto on the backend):
 *  `partner` is the NCC for IQC and the KH for OQC, `ref` the ID No / Line. Any field can be null —
 *  these come straight from factory workbook cells that are often left blank. */
export type PlanDayLot = {
  code: string | null;
  /** OQC only — the item's second code (model), shown under `code` in the same column. Null for IQC. */
  code2: string | null;
  name: string | null;
  partner: string | null;
  ref: string | null;
  qty: number | null;
  status: 'OK' | 'NG' | 'CHECKING' | 'PENDING';
};

export type PlanDayLots = {
  date: string;
  vertical: 'IQC' | 'OQC';
  lots: PlanDayLot[];
};

/** The QC note against one plan day for ONE vertical. A day nobody wrote on comes back with note: "". */
export type PlanDayNote = {
  date: string;
  vertical: 'IQC' | 'OQC';
  note: string;
  updatedBy: string | null;
  updatedAt: string | null;
};
