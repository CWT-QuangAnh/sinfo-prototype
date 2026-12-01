export type OqcLotStatus = 'PENDING' | 'OK' | 'NG' | 'PARTIAL_OK';
export type OqcItemType = 'DIM' | 'CHECK';
export type OqcVerdict = 'OK' | 'WARN' | 'NG';

/** One sample cell (NO.1..NO.5). value XOR valueText by sample kind; cavityNo is always 0 for OQC. */
export type OqcSample = {
  cavityNo: number;
  measureSeq: number;
  value: number | null; // numeric (DIM); null for text/check samples
  valueText: string | null; // text (CHECK); null for numeric samples
  isOk: boolean | null; // true/false only for master-resolved numeric items; null = N/A
  verdict: OqcVerdict | null; // inspector's ○/△/✕ glyph — authoritative; preferred over isOk for color
};

/** One File-2 inspection item (one row of the "Data xuất hàng" sheet). */
export type OqcInspectionItem = {
  seq: number; // col-A display No.; may repeat across an A-merge
  groupName: string | null; // merged-region group; null = ungrouped
  itemName: string;
  specRaw: string | null; // "Quy cách" text, verbatim
  method: string | null;
  itemType: OqcItemType;
  verdict: OqcVerdict | null; // item-level
  verdictSymbol: string | null; // ○ | △ | ✕ | null
  drawingDimId: number | null; // non-null ⇒ SPC-linkable numeric item
  samples: OqcSample[];
};

export type OqcLotDetail = {
  id: number;
  lotNo: string;
  componentCode: string | null;
  lineCode: string | null; // hardcoded null on the backend (File-1 not in scope)
  customerCode: string | null;
  productionDate: string | null;
  shipDate: string | null;
  status: OqcLotStatus;
  okCount: number;
  ngCount: number;
  warnCount: number; // "Sát NG" — items whose worst per-sample glyph is △
  componentId: number | null;
  inspectionDate: string | null;
  quantityTotal: number | null;
  modelNo: string | null;
  partName: string | null;
  partNo: string | null;
  customerPartNo: string | null; // customer's part number (Component.drawingNo, K5)
  customerName: string | null;
  inspectorName: string | null;
  approverName: string | null;
  sourceFilePath: string | null;
  inspectionItems: OqcInspectionItem[];
};

/** One row of the OQC lots list ("Danh sách đo"). Mirrors OqcLotSummaryDto exactly:
 *  NO supplierCode (differs from IqcLotSummary — honor the spec). */
export type OqcLotSummary = {
  id: number;
  lotNo: string;
  componentCode: string | null;
  customerPartNo: string | null; // customer's part number (Component.drawingNo, K5)
  lineCode: string | null; // hardcoded null on the backend (File-1 not in scope)
  customerCode: string | null;
  customerName: string | null; // display name (denormalized from the OQC sheet's AL2)
  productionDate: string | null;
  inspectionDate: string | null; // measurement date ("Ngày đo")
  shipDate: string | null;
  status: OqcLotStatus;
  okCount: number;
  ngCount: number;
  warnCount: number; // "Sát NG" — items whose worst per-sample glyph is △
  modelNo: string | null; // lot model ("Model")
  partNo: string | null; // internal part code (D02MKT-001 style)
};

/** User-facing "Đánh giá" filter value (lowercase wire contract). ok=status OK, ng=status NG,
 *  warn="Sát NG" (warnCount>0). Sent as ?result= to GET /api/oqc/lots. */
export type OqcLotResult = 'ok' | 'ng' | 'warn';

/** Server-side filters for GET /api/oqc/lots. The endpoint has NO `status` param (unlike IQC),
 *  so the minimal list (F7) sends an empty filter; the shape is here for future component/date filters. */
export type OqcLotFilter = {
  componentId?: number;
  /** Registry "Mã linh kiện" filter: an oqc_products.customerPartCode, matched to the lot's part_no
   *  dash-/case-insensitively on the backend. Drives the list's Mã linh kiện dropdown (not the SPC one). */
  partNo?: string;
  /** "Model" filter: an oqc_products.model. Matches the displayed Model column (registry-first, lot
   *  model_no fallback) on the backend. Drives the list's Model dropdown. */
  model?: string;
  customerId?: number;
  lineId?: number;
  from?: string;
  to?: string;
  result?: OqcLotResult; // "Đánh giá" bucket — server-side so pagination meta stays accurate
};

/** One wall OQC lot-card: a recently-measured (lot, dimension) pair + the ordered value series that
 *  backs the sparkline + tolerance band. Mirrors OqcLotCardDto (customerCode, not supplierCode like
 *  IQC). lsl/usl are ABSOLUTE bounds (toleranceMin/max). status is the wall's lowered verdict. */
export type OqcLotCard = {
  componentCode: string | null;
  lotNo: string | null;
  partName: string | null;
  customerCode: string | null;
  customerName: string | null;
  dimensionCode: string | null;
  /** Sheet group label ("Phần cắt D"); null when ungrouped. Distinguishes two same-named items. */
  groupName: string | null;
  dimensionName: string | null;
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  unit: string | null;
  values: number[];
  status: 'ok' | 'warn' | 'ng';
  /** Numeric component PK — feeds the SPC deep-link (`spcComponent`). */
  componentId: number | null;
  /** Numeric drawing-dimension PK — feeds the OQC SPC deep-link (`spcDim`). */
  dimensionId: number | null;
};

/** Monthly OQC summary for the overview KPI strip. Mirrors the backend OqcSummaryDto exactly.
 *  okCount/ngCount/partialCount/warnCount come from measured lots; plannedCount/waitingCount from
 *  the production plan; okPercent/ngPercent are server-computed pass-rates (read, do not recompute). */
export type OqcSummary = {
  month: string;
  totalLots: number;
  plannedCount: number;
  waitingCount: number;
  okCount: number;
  ngCount: number;
  partialCount: number;
  warnCount: number;
  okPercent: number;
  ngPercent: number;
};
