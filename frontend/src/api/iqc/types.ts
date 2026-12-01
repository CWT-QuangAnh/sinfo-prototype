export type IqcLotStatus = 'PENDING' | 'OK' | 'NG' | 'PARTIAL_OK';

export type IqcLotSummary = {
  id: number;
  lotNo: string;
  componentCode: string | null;
  supplierCode: string | null;
  inspectionDate: string;
  status: IqcLotStatus;
  okCount: number;
  ngCount: number;
  warnCount: number;
  verifiedAt: string | null;
  /**
   * BE-2 inspection_mode, surfaced as the checklist "Loại" column. Optional: the
   * list endpoint returns it but the detail endpoint (IqcLotDetail) does not, so a
   * required field would be a type-lie. `null` means no mode was recorded.
   */
  type?: 'CAV' | 'LOTNO' | null;
  /**
   * Inspector's "Đánh giá cuối cùng" checkbox, read verbatim from the report (OK/NG). This is the
   * authoritative headline verdict — it overrides the computed `status`/count roll-up. `null` when
   * the source had no checkbox, in which case the UI falls back to the count-derived result.
   */
  finalVerdict?: 'OK' | 'NG' | null;
  /** "Người KT" — the report's inspector name, shown in the checklist column. `null` when the source
   *  report carried no inspector. The detail endpoint carries the same value (`IqcLotDetail`). */
  inspectorName?: string | null;
};

export type CavitySample = {
  cavityNo: number;
  measureSeq: number;
  value: number | null;        // null for non-numeric samples (DEV-4)
  valueText: string | null;    // raw text for range/visual results; null for numeric
  isOk: boolean | null;        // null (N/A) for non-numeric samples
  /** LOTNO-mode: the lot this sample belongs to (col A). `null` in CAV mode / pre-column rows —
   *  the matrix then falls back to the lot's aggregate label. */
  lotNo: string | null;
};

export type DimensionBlock = {
  drawingDimId: number;
  dimensionCode: string;
  nominal: number | null;
  /** Drawing value verbatim — the only nominal for negative-allowance callouts ("8.568 -0.03/-0.15"),
   *  whose parsed nominal is null (DB ck_drawing_tolerance forbids a nominal outside its own window). */
  nominalRaw: string | null;
  toleranceMin: number | null;
  toleranceMax: number | null;
  unit: string | null;
  dimensionName: string | null; // "Mục" — e.g. "Chiều rộng" (matrix column sub-label)
  toleranceRaw: string | null; // human notation "±0.03" / "+0.02/-0.03" (log spec format)
  verdict: 'OK' | 'WARN' | 'NG' | null;
  verdictSymbol: string | null;
  /** 1-based matrix page (position-set group): the main page + same-position continuation sheets
   *  share a page; new-position continuation sheets get their own. The matrix renders one table per
   *  page — row identity (cav/lot, seq) is independent per page, so pages are never merged. */
  page: number;
  cavities: CavitySample[];
};

/** One row of the computed defect log — derived backend-side from the measured values against the
 *  drawing tolerance (one row per vị trí + mã lỗi), not read back from the sheet's typed table. */
export type IqcDefect = {
  ordinal: number;
  position: string | null; // Vị Trí Bản Vẽ (= dimensionCode of the matrix column)
  specRaw: string | null; // Kích Thước, e.g. "2.73 ±0.03"
  phenomenon: string | null; // Hiện Tượng, e.g. "ACTUAL CLOSE TO MIN 9.166; 9.165"
  code: number | null; // Mã lỗi: 201 NG MIN / 202 NG MAX / 211 sát MIN (△) / 212 sát MAX (△)
  scope: string | null; // Phạm vi — the breaching cavities ("CAV 1, 3") or lot labels
  count: number | null; // Số vụ — number of breaching samples
  sheetPage: number; // 1-based matrix page of this defect's position — the Log "Trang" column (G11)
};

export type IqcLotDetail = IqcLotSummary & {
  componentId: number;
  reportNo: string | null;
  /** NCC display name resolved from the supplier master; null when unresolved (UI falls back to
   *  `supplierCode`). The list endpoint carries only the code; the detail endpoint adds the name. */
  supplierName: string | null;
  inspectedByEmpCode: string | null;
  verifiedByUserName: string | null;
  sourceFilePath: string | null;
  importedAt: string;
  // --- phiếu-đo header parity ---
  rev: string | null;
  partName: string | null;
  lotQuantity: number | null;
  sampleQuantity: number | null;
  aql: string | null;
  inspectionLevel: string | null;
  inspectionAdjustment: string | null;
  /** "Ngày hàng về" (ISO date) — actual_receive_date bridged from iqc_arrivals; null when unmatched. */
  arrivalReceiveDate: string | null;
  distinction: string | null;
  roomTemperature: string | null;
  rohs: string | null;
  inspectorName: string | null;
  approverName: string | null;
  confirmerName: string | null;
  lotNos: string[];
  measurementsByDimension: DimensionBlock[];
  defects: IqcDefect[];
  /** Count of continuation sheets that yielded no dimensions (unexpected layout) and so are NOT in
   *  the matrix. Normally 0 now that all VN sheets are parsed; >0 → an honest incompleteness notice. */
  overflowSheetCount: number;
};

export type IqcSummary = {
  month: string;
  plannedCount: number;
  waitingCount: number;
  okCount: number;
  ngCount: number;
  partialCount: number;
  warnCount: number;
  okPercent: number;
  /** Arrival-schedule ("Chất lượng") pass/fail — what the WALL tile shows; the /iqc page keeps the
   *  measured-lot okCount/ngCount/okPercent above. */
  arrivalOkCount: number;
  arrivalNgCount: number;
  arrivalOkPercent: number;
  /** Wall KẾ HOẠCH numerator — units with "Ngày thực tế nhận" from month start to today. Its own
   *  population: NOT arrivalOk + arrivalNg + waiting. */
  receivedCount: number;
};

/**
 * Wall IQC "mã NPL đang đo" card (GET /dashboard/iqc/lot-cards). `lsl`/`usl` are ABSOLUTE bounds
 * (not offsets); `values` is the ordered numeric series behind the sparkline. `dimensionName` is the
 * friendly label ("Mục") and may be null; there is no stored drawing-position number.
 */
export type IqcLotCard = {
  componentCode: string | null;
  partName: string | null;
  supplierCode: string | null;
  /** Lot inspection date (ISO "yyyy-MM-dd"), shown as "ngày KT" on the wall card. */
  inspectionDate: string | null;
  dimensionCode: string | null;
  dimensionName: string | null;
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  unit: string | null;
  values: number[];
  status: 'ok' | 'warn' | 'ng';
  /** Numeric component PK — feeds the SPC deep-link (`spcComponent`). */
  componentId: number | null;
  /** Numeric lot PK — feeds the SPC deep-link (`spcLot`) so the dimension-code resolves. */
  iqcLotId: number | null;
};

export type RecentDimension = {
  /** Lot id for the "Thao tác" link → /iqc/phieu/:id. */
  iqcLotId: number | null;
  dimensionCode: string;
  /** "Mục" sub-label ("Vị trí") for the "#code · name" cell, may be null. */
  dimensionName: string | null;
  /** Drawing-dimension unit ("mm") — appended to the Kích thước filter label, may be null. */
  unit: string | null;
  componentCode: string | null;
  /** Numeric component PK — feeds the SPC deep-link (spcComponent), may be null. */
  componentId: number | null;
  /** NCC — supplier code from the lot, may be null. */
  supplierCode: string | null;
  lotNo: string | null;
  value: number;
  /** Spec nominal for the "nominal ±tol" range line, may be null. */
  nominal: number | null;
  /** Absolute LSL / USL bounds (not offsets), may be null. */
  toleranceMin: number | null;
  toleranceMax: number | null;
  verdictSymbol: string | null;
  inspectionDate: string;
};

export type IqcLotResult = 'ok' | 'ng' | 'warn';

export type IqcLotFilter = {
  componentId?: number;
  supplierId?: number;
  from?: string;
  to?: string;
  status?: IqcLotStatus;
  result?: IqcLotResult;
  /** inspection_mode — checklist "Loại" filter, applied server-side so pagination stays accurate. */
  type?: 'CAV' | 'LOTNO';
};

/**
 * Derive a lot's measured result from its OK/NG/WARN counts, mirroring BE-3's
 * mutually-exclusive precedence (NG > WARN > OK). Returns null when no
 * measurements exist yet (a PENDING / not-yet-measured lot) — callers must not
 * render an "OK" verdict for that honest empty case.
 */
export const deriveLotResult = (
  lot: Pick<IqcLotSummary, 'okCount' | 'ngCount' | 'warnCount'>,
): IqcLotResult | null =>
  lot.ngCount > 0 ? 'ng' : lot.warnCount > 0 ? 'warn' : lot.okCount > 0 ? 'ok' : null;
