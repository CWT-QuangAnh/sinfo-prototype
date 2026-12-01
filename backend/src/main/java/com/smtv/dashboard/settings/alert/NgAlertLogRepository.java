package com.smtv.dashboard.settings.alert;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface NgAlertLogRepository extends JpaRepository<NgAlertLog, Long> {

    // JPQL (NOT nativeQuery): Hibernate knows the date properties are LocalDate, so the projection
    // maps cleanly. A native query would return the date column as java.sql.Date and Spring Data has
    // no built-in java.sql.Date -> LocalDate converter for native interface projections (throws
    // ConverterNotFoundException). This matches the repo's existing IqcDayCount/OqcDayCount JPQL
    // projections; the only native queries in the codebase deliberately return Object[] to avoid this.
    // NgAlertLog is an entity, so the NOT IN subquery references it by entity name. lotId is NOT NULL
    // so NOT IN is null-safe.

    /** Log vertical for IQC arrival lines. Deliberately NOT 'IQC': V27 pre-seeded {@code ng_alert_log}
     *  with vertical='IQC' rows keyed by {@code iqc_lots} ids, and {@code iqc_arrivals} ids live in the
     *  same number range — sharing the vertical would let an old lot id silently swallow an arrival's
     *  alert. Fits {@code vertical VARCHAR(8)}. */
    String IQC_ARRIVAL_VERTICAL = "IQC_ARR";

    /** IQC arrival lines ("Lịch hàng về") QC marked NG, due on {@code day}, not yet emailed about.
     *
     *  <p>The verdict is the workbook's "Chất lượng" column, NOT {@code IqcLot.ngCount}: QC's own call
     *  lives in the arrival file, and the measurement file's counter is a derived number that can
     *  disagree with it. 'CHECKING' (Đang Ktra) is still undecided and must not alert.
     *
     *  <p>Grouped by {@code dedup_key} (= ID NO, see V71) because the factory routinely writes one lot
     *  across two lines — every IQC headline counts DISTINCT dedup_key, so the mail lists such a lot
     *  once, represented by MIN(id). If that representative is later sync-deleted and re-ingested with
     *  a fresh id the lot re-alerts once; the whole feature is at-least-once by design.
     *
     *  <p>The day scope keeps the mail about the current shift: "Ngày yêu cầu nhận kết quả đo"
     *  (required_date) is the arrival line's inspection day. NCC is shown by code (project-wide
     *  convention) via an ad-hoc join on the best-effort supplier_id, falling back to the raw
     *  supplier_name for lines that never matched the master. */
    @Query("""
        SELECT MIN(a.id) AS id, a.drawingCode AS componentCode, a.description AS name,
               COALESCE(s.code, a.supplierName) AS partner, a.requiredDate AS inspectionDate
        FROM IqcArrival a
        LEFT JOIN com.smtv.dashboard.master.supplier.entity.Supplier s ON s.id = a.supplierId
        WHERE a.quality = 'NG'
          AND a.requiredDate = :day
        GROUP BY a.dedupKey, a.drawingCode, a.description, s.code, a.supplierName, a.requiredDate
        HAVING MIN(a.id) NOT IN (SELECT g.lotId FROM NgAlertLog g WHERE g.vertical = 'IQC_ARR')
        ORDER BY MIN(a.id)
        """)
    List<NgAlertRow> findUnalertedIqcNgArrivals(@Param("day") LocalDate day);

    /** OQC lots inspected on {@code day} whose NG verdict comes from the production-plan file
     *  (oqc_arrivals "KẾT QUẢ"), not yet emailed about.
     *
     *  <p>The verdict is NOT {@code OqcLot.ngCount}: that counter is derived from the measurement
     *  glyphs and is known to disagree with QC's own call. The lot's {@code part_no} and the arrival's
     *  {@code drawing_no} live in different code spaces, so they meet through the {@code oqc_products}
     *  registry with case-/dash-insensitive normalization — the same bridge
     *  {@code OqcLotRepository.searchWithArrivalStatus} uses to render the lot's status on screen; keep
     *  the two in sync. MAX keeps the subquery scalar; no matching arrival yields null (≠ 'NG' → no mail). */
    @Query("""
        SELECT l.id AS id, l.partNo AS componentCode, l.partName AS name,
               c.code AS partner, l.inspectionDate AS inspectionDate
        FROM OqcLot l
        LEFT JOIN com.smtv.dashboard.master.customer.entity.Customer c ON c.id = l.customerId
        WHERE l.inspectionDate = :day
          AND (SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op
               WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                 AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '')
                 AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                 AND a.proDate = l.inspectionDate) = 'NG'
          AND l.id NOT IN (SELECT g.lotId FROM NgAlertLog g WHERE g.vertical = 'OQC')
        ORDER BY l.id
        """)
    List<NgAlertRow> findUnalertedOqcNgLots(@Param("day") LocalDate day);
}
