package com.smtv.dashboard.oqc.repository;

import com.smtv.dashboard.oqc.entity.OqcLot;
import com.smtv.dashboard.oqc.entity.OqcLotStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface OqcLotRepository extends JpaRepository<OqcLot, Long> {

    /** Lot identity: one inspection record per component per measurement date (INS.DATE). */
    Optional<OqcLot> findByComponentIdAndInspectionDate(Long componentId, LocalDate inspectionDate);

    long countBySourceFilePath(String sourceFilePath);

    /** Every lot ever ingested from this workbook, oldest id first. One workbook is one inspection
     *  event (QC confirmed a path is never reused for another day), so this normally yields 0 or 1;
     *  a longer list is legacy duplication left behind when an edited INS.DATE re-keyed the lot, and
     *  {@code OqcUpserter} prunes it on the next ingest. */
    List<OqcLot> findBySourceFilePathOrderByIdAsc(String sourceFilePath);

    /** Latest measured month resolver: the newest inspection date across all lots, or null when
     *  none exist. The wall summary uses its YearMonth so an absent month request shows the latest
     *  month with data instead of the current (empty) month. */
    @Query("SELECT MAX(l.inspectionDate) FROM OqcLot l")
    LocalDate findMaxInspectionDate();

    /**
     * Paginated lots filtered by optional component / customer / line / date-range (inspection_date)
     * and the user-facing "Đánh giá" {@code result} bucket. Ordered inspection_date DESC then id DESC
     * for a stable newest-first list.
     *
     * <p>{@code result} buckets (compared against the enum NAME, NOT mutually exclusive): OK ⇒
     * status=OK; NG ⇒ status=NG; WARN ("Sát NG") ⇒ warnCount&gt;0 whatever the status.
     */
    @Query("""
        SELECT l FROM OqcLot l
        WHERE (:componentId IS NULL OR l.componentId = :componentId)
        AND (:customerId IS NULL OR l.customerId = :customerId)
        AND (:lineId IS NULL OR l.lineId = :lineId)
        AND (CAST(:from AS date) IS NULL OR l.inspectionDate >= :from)
        AND (CAST(:to AS date) IS NULL OR l.inspectionDate <= :to)
        AND (:result IS NULL
             OR (:result = 'OK'   AND l.status = com.smtv.dashboard.oqc.entity.OqcLotStatus.OK)
             OR (:result = 'NG'   AND l.status = com.smtv.dashboard.oqc.entity.OqcLotStatus.NG)
             OR (:result = 'WARN' AND l.warnCount > 0))
        ORDER BY l.inspectionDate DESC, l.id DESC
        """)
    Page<OqcLot> search(@Param("componentId") Long componentId,
                        @Param("customerId") Long customerId,
                        @Param("lineId") Long lineId,
                        @Param("from") LocalDate from,
                        @Param("to") LocalDate to,
                        @Param("result") String result,
                        Pageable pageable);

    /**
     * List-view variant of {@link #search}: each row is {@code [OqcLot, arrivalKetQua]} where the
     * status shown on the OQC lots list derives from the matching File-1 arrival's KẾT QUẢ, not the
     * lot's measured status. No matching arrival, or a blank KẾT QUẢ, yields a null scalar → the caller
     * maps that to PENDING. {@code MAX(a.ketQua)} keeps the correlated subquery scalar (one value per
     * lot) and never fans the lot into duplicate rows.
     *
     * <p><b>Match key = same Mã linh kiện + same date.</b> The lot and the arrival carry DIFFERENT raw
     * code spaces (verified against prod data): {@code oqc_lots.part_no} is the Sinfonia K4 code (e.g.
     * "D02PYJ-001"), while {@code oqc_arrivals.drawing_no} is the customer drawing number without its
     * revision letter (e.g. "D23A13097013"). They meet only through the {@code oqc_products} registry —
     * the same hub both ingests gate on — matched with the registry's own case-/dash-insensitive
     * normalization ({@code REPLACE(LOWER(TRIM(x)),'-','')}). A raw {@code drawing_no = component.code}
     * join matches ZERO rows in prod. Date: {@code inspection_date == pro_date} (exact — prod shows
     * every code-matched pair also shares the date).
     *
     * <p>The {@code result} buckets differ from {@link #search} in that OK/NG compare the DERIVED status,
     * so the list filter matches the displayed column. WARN ("Sát NG") stays measurement-based
     * (warnCount &gt; 0). SPC/Trend keep using {@link #search} with the measured status.
     *
     * <p>{@code partNo} is the registry-sourced "Mã linh kiện" filter: the dropdown value is an
     * {@code oqc_products.customer_part_code}, matched to {@code oqc_lots.part_no} with the same
     * dash-/case-insensitive normalization the registry uses, so a dashed lot code still matches a
     * dash-free registry code. Null → no "Mã linh kiện" filter.
     *
     * <p>{@code model} is the "Model" filter (dropdown sourced from {@code oqc_products.model}). It
     * mirrors the displayed Model column, which is registry-first: a lot whose {@code part_no} maps to
     * an ACTIVE registry row matches that row's model; an unregistered lot (no active registry row for
     * its {@code part_no}) matches its own {@code model_no}. Null → no "Model" filter.
     */
    @Query(value = """
        SELECT l, (
            SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op
            WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
              AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '')
              AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
              AND a.proDate = l.inspectionDate
        )
        FROM OqcLot l
        WHERE (:componentId IS NULL OR l.componentId = :componentId)
        AND (CAST(:partNo AS string) IS NULL OR REPLACE(LOWER(TRIM(l.partNo)), '-', '') = REPLACE(LOWER(TRIM(CAST(:partNo AS string))), '-', ''))
        AND (CAST(:model AS string) IS NULL
             OR EXISTS (SELECT 1 FROM com.smtv.dashboard.master.oqcproduct.entity.OqcProduct opm
                        WHERE opm.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                          AND REPLACE(LOWER(TRIM(opm.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                          AND opm.model = CAST(:model AS string))
             OR (NOT EXISTS (SELECT 1 FROM com.smtv.dashboard.master.oqcproduct.entity.OqcProduct opx
                             WHERE opx.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                               AND REPLACE(LOWER(TRIM(opx.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', ''))
                 AND l.modelNo = CAST(:model AS string)))
        AND (:customerId IS NULL OR l.customerId = :customerId)
        AND (:lineId IS NULL OR l.lineId = :lineId)
        AND (CAST(:from AS date) IS NULL OR l.inspectionDate >= :from)
        AND (CAST(:to AS date) IS NULL OR l.inspectionDate <= :to)
        AND (:result IS NULL
             OR (:result = 'OK' AND (
                   SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op
                   WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                     AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '')
                     AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                     AND a.proDate = l.inspectionDate) = 'OK')
             OR (:result = 'NG' AND (
                   SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op
                   WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                     AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '')
                     AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                     AND a.proDate = l.inspectionDate) = 'NG')
             OR (:result = 'WARN' AND l.warnCount > 0 AND (
                   SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op
                   WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                     AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '')
                     AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                     AND a.proDate = l.inspectionDate) IN ('OK', 'NG')))
        ORDER BY l.inspectionDate DESC, l.id DESC
        """,
        countQuery = """
        SELECT COUNT(l) FROM OqcLot l
        WHERE (:componentId IS NULL OR l.componentId = :componentId)
        AND (CAST(:partNo AS string) IS NULL OR REPLACE(LOWER(TRIM(l.partNo)), '-', '') = REPLACE(LOWER(TRIM(CAST(:partNo AS string))), '-', ''))
        AND (CAST(:model AS string) IS NULL
             OR EXISTS (SELECT 1 FROM com.smtv.dashboard.master.oqcproduct.entity.OqcProduct opm
                        WHERE opm.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                          AND REPLACE(LOWER(TRIM(opm.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                          AND opm.model = CAST(:model AS string))
             OR (NOT EXISTS (SELECT 1 FROM com.smtv.dashboard.master.oqcproduct.entity.OqcProduct opx
                             WHERE opx.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                               AND REPLACE(LOWER(TRIM(opx.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', ''))
                 AND l.modelNo = CAST(:model AS string)))
        AND (:customerId IS NULL OR l.customerId = :customerId)
        AND (:lineId IS NULL OR l.lineId = :lineId)
        AND (CAST(:from AS date) IS NULL OR l.inspectionDate >= :from)
        AND (CAST(:to AS date) IS NULL OR l.inspectionDate <= :to)
        AND (:result IS NULL
             OR (:result = 'OK' AND (
                   SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op
                   WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                     AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '')
                     AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                     AND a.proDate = l.inspectionDate) = 'OK')
             OR (:result = 'NG' AND (
                   SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op
                   WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                     AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '')
                     AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                     AND a.proDate = l.inspectionDate) = 'NG')
             OR (:result = 'WARN' AND l.warnCount > 0 AND (
                   SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op
                   WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                     AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '')
                     AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                     AND a.proDate = l.inspectionDate) IN ('OK', 'NG')))
        """)
    Page<Object[]> searchWithArrivalStatus(@Param("componentId") Long componentId,
                                           @Param("partNo") String partNo,
                                           @Param("model") String model,
                                           @Param("customerId") Long customerId,
                                           @Param("lineId") Long lineId,
                                           @Param("from") LocalDate from,
                                           @Param("to") LocalDate to,
                                           @Param("result") String result,
                                           Pageable pageable);

    /**
     * Wall aggregate. {@code total}/{@code ok}/{@code ng}/{@code partial} count every measured lot
     * in the window.
     *
     * <p>{@code warn} (the wall's △) is narrower on purpose: it counts only a △ lot whose plan row
     * in File 1 already reads {@code OK} or {@code NG}. △ sits beside OK/NG/Chờ KT on the tile, and
     * those are all KẾT QUẢ plan verdicts — so a △ raised on a lot the factory has not signed off
     * yet ({@code ket_qua} blank, or {@code CHECKING} = "Đang Ktra") would contradict the cards next
     * to it. The lot ↔ arrival match is the same registry+date correlation
     * {@link #searchWithArrivalStatus} uses, and the WARN bucket there carries the identical gate so
     * the card and its drill-down list cannot disagree.
     */
    @Query("""
        SELECT
          COUNT(l) AS total,
          COALESCE(SUM(CASE WHEN l.status = com.smtv.dashboard.oqc.entity.OqcLotStatus.OK THEN 1 ELSE 0 END), 0) AS ok,
          COALESCE(SUM(CASE WHEN l.status = com.smtv.dashboard.oqc.entity.OqcLotStatus.NG THEN 1 ELSE 0 END), 0) AS ng,
          COALESCE(SUM(CASE WHEN l.status = com.smtv.dashboard.oqc.entity.OqcLotStatus.PARTIAL_OK THEN 1 ELSE 0 END), 0) AS partial,
          COALESCE(SUM(CASE WHEN l.warnCount > 0 AND (
                SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op
                WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE
                  AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '')
                  AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(l.partNo)), '-', '')
                  AND a.proDate = l.inspectionDate) IN ('OK', 'NG')
            THEN 1 ELSE 0 END), 0) AS warn
        FROM OqcLot l
        WHERE l.inspectionDate >= :from AND l.inspectionDate <= :to
        """)
    OqcSummaryCounts summaryCounts(@Param("from") LocalDate from, @Param("to") LocalDate to);

    /**
     * Distinct ACTIVE components that have at least one OQC lot, ordered by code.
     * Scopes the OQC component selectors to OQC data only — OqcLot stores componentId as a plain FK
     * (no JPA association), so this is an ad-hoc join to Component on the id. {@code partNo} is
     * aggregated with MAX because it lives on the lot, not the component (it is 1:1 with a component
     * in practice), so grouping keeps one option row per component.
     */
    @Query("""
        SELECT new com.smtv.dashboard.oqc.api.dto.OqcComponentOptionDto(c.id, c.code, c.nameVi, c.drawingNo, MAX(l.partNo))
        FROM OqcLot l, com.smtv.dashboard.master.component.entity.Component c
        WHERE c.id = l.componentId
          AND c.status = com.smtv.dashboard.master.component.entity.ComponentStatus.ACTIVE
        GROUP BY c.id, c.code, c.nameVi, c.drawingNo
        ORDER BY c.code
        """)
    List<com.smtv.dashboard.oqc.api.dto.OqcComponentOptionDto> findDistinctComponentOptions();
}
