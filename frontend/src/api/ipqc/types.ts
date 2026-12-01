export type IpqcMachine = 'JAM' | 'COIL' | 'WELD' | 'PIN' | 'ASSY' | 'TAPE' | 'GRIND';

export interface IpqcLotSummary {
  id: number;
  machine: IpqcMachine;
  sku: string;
  model: string | null;
  inspectionDate: string;
  shift: string | null;
  /** Which physical machine produced the phiếu ("052"); "" when neither sheet nor file name gave one. */
  machineNo: string | null;
  operator: string | null;
  verdict: 'OK' | 'NG';
  /** Count of Sát NG (△) dimensions — independent of `verdict` (an OK lot can still have warnings). */
  warnCount: number;
}

export interface IpqcItem {
  id: number;
  ordinal: number;
  stt: string | null;
  name: string;
  type: 'check' | 'dim';
  stdText: string | null;
  tool: string | null;
  unit: string | null;
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  verdict: 'OK' | 'NG' | 'WARN' | null;
  /** Positional; null marks a gap (only GRIND produces them). */
  readings: (number | null)[];
}

export interface IpqcLotDetail extends IpqcLotSummary {
  formCode: string | null;
  confirmedBy: string | null;
  /** PIN sheets only — the "Bản vẽ bobin"/"Bản vẽ pin" header labels of THIS phiếu. Null on the other
   *  machines, and pinDrawingNo is null when the sheet left that label blank. */
  bobinDrawingNo: string | null;
  pinDrawingNo: string | null;
  /** GRIND header extras; null for the other machines. */
  extra: Record<string, unknown> | null;
  items: IpqcItem[];
}

/** SpcResult field names match the IQC FE (api/iqc/spc.ts) and the backend SpcResult/HistogramBin. */
export interface SpcResult {
  n: number;
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  cp: number | null;
  cpk: number | null;
  histogram: { lower: number; upper: number; count: number }[];
}

/** One lot's point on the IPQC Cpk/X̄-over-time series. cpk/mean null ⇒ no variation. */
export interface IpqcSpcTrendPoint {
  /** The contributing lot — (date, shift) is not unique, a machine runs the same sku several times
   *  in a shift, so this is what identifies "the lot I am viewing" on the Cpk chart. */
  lotId: number;
  date: string;
  shift: string | null;
  cpk: number | null;
  mean: number | null;
  n: number;
}

/** SPC panel payload: pooled capability + per-lot trend (one point in single-lot mode). */
export interface IpqcSpcResponse {
  spc: SpcResult;
  trend: IpqcSpcTrendPoint[];
}

export interface IpqcMachineProgress {
  id: IpqcMachine;
  done: number;
  total: number;
}

export interface IpqcSummary {
  month: string;
  okPercent: number;
  /** Verdict counts over the month's measured lots. These use the "Đánh giá" filter's buckets, which
   *  OVERLAP — a passing lot holding a near-tolerance dimension is in both okCount and warnCount — so
   *  they do not sum to the measured total. Each one equals the row count its filter returns. */
  okCount: number;
  warnCount: number;
  ngCount: number;
  machines: IpqcMachineProgress[];
}

/** The /ipqc KPI cards for one machine tab in one month. `plannedCount` is the plan workbook's
 *  target; the other three are measured-lot counts in the "Đánh giá" filter's OVERLAPPING buckets
 *  (same caveat as IpqcSummary) — each equals the row count clicking that card returns. */
export interface IpqcMachineSummary {
  machine: IpqcMachine;
  month: string;
  plannedCount: number;
  okCount: number;
  warnCount: number;
  ngCount: number;
}

export interface IpqcLotFilter {
  machine?: IpqcMachine;
  sku?: string;
  /** Narrows a PIN pin-drawing shared by several models (one "Mã IPQC" entry per bobin) to one. */
  model?: string;
  from?: string;
  to?: string;
  result?: 'ok' | 'ng' | 'warn';
}

/** One ACTIVE "Mã IPQC" entry (drawing code + model) for the machine's filter dropdown. A PIN code
 *  shared by several models arrives once per model. */
export interface IpqcSkuOption {
  sku: string;
  model: string | null;
}
