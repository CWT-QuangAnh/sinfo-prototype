package com.smtv.dashboard.iqc.repository;

import com.smtv.dashboard.iqc.entity.IqcMeasurement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface IqcMeasurementRepository extends JpaRepository<IqcMeasurement, Long> {
    List<IqcMeasurement> findByIqcLotId(Long iqcLotId);

    /** Every sample of a whole set of lots in ONE query — the per-lot capability history on the Excel
     *  export needs each charted dimension across ~20 lots, which lot-by-lot would be an N+1. */
    List<IqcMeasurement> findByIqcLotIdIn(java.util.Collection<Long> iqcLotIds);

    /**
     * Deletes all measurements belonging to the given lot.
     *
     * <p><b>Partition-scan note:</b> this JPQL DELETE does not include the partition key
     * ({@code inspection_date}), so PostgreSQL scans ALL partitions. Acceptable at the current
     * 13-partition count (one year); revisit (e.g. add {@code inspection_date} to prune to one
     * partition) if the partition set grows to multiple years.
     */
    @Modifying
    @Query("DELETE FROM IqcMeasurement m WHERE m.iqcLotId = :lotId")
    int deleteByIqcLotId(@Param("lotId") Long lotId);

    long countByIqcLotId(Long iqcLotId);

    /** Recent numeric samples (value_text rows excluded), newest inspection first, then newest
     *  insert-order (id DESC) as tiebreaker for exact save-order ("lưu vào hệ thống").
     *  The service de-dups to one row per (lot, dimension). */
    @Query("SELECT m FROM IqcMeasurement m WHERE m.value IS NOT NULL ORDER BY m.inspectionDate DESC, m.id DESC")
    java.util.List<IqcMeasurement> findRecentNumeric(org.springframework.data.domain.Pageable pageable);

    /** Recent numeric samples whose inspection_date is in [from, to] (inclusive), newest inspection
     *  first then newest insert-order. The lot-card service de-dups these seeds to one per
     *  (component, dimension code) so the wall shows the month's positions, not per-lot duplicates. */
    @Query("SELECT m FROM IqcMeasurement m WHERE m.value IS NOT NULL "
        + "AND m.inspectionDate >= :from AND m.inspectionDate <= :to "
        + "ORDER BY m.inspectionDate DESC, m.id DESC")
    java.util.List<IqcMeasurement> findRecentNumericBetween(@Param("from") LocalDate from,
                                                            @Param("to") LocalDate to,
                                                            org.springframework.data.domain.Pageable pageable);

    /** Distinct 'YYYY-MM' with ≥1 numeric measurement, newest first — resolves the wall's blank-month
     *  fallback to the latest month that actually has measured data (mirrors IqcSummaryService). */
    @Query(value = "SELECT DISTINCT to_char(inspection_date, 'YYYY-MM') AS ym FROM iqc_measurements "
        + "WHERE value IS NOT NULL ORDER BY ym DESC", nativeQuery = true)
    List<String> distinctMeasurementMonths();

    /**
     * Per-component measured cavity ids, all-time, CAV-mode only ({@code cavity_no > 0}).
     * Returns {@code Object[]{ components.code (String), cavity_no (Number) }} — native (not an
     * interface projection) to dodge Postgres alias-casing pitfalls; the caller maps to a Set per code.
     * No {@code inspection_date} bound is intentional: CAV coverage is cumulative, so the diff needs the
     * full historical cavity footprint — a narrow window would miss cavities measured outside it (the
     * resulting all-partition scan is acceptable at this data scale).
     * Feeds {@code CavDiscrepancyService} (B-MOLD-2).
     */
    @Query(value = """
        SELECT DISTINCT c.code AS code, m.cavity_no AS cav
        FROM iqc_measurements m
        JOIN iqc_lots l   ON m.iqc_lot_id = l.id
        JOIN components c ON l.component_id = c.id
        WHERE m.cavity_no > 0
        """, nativeQuery = true)
    List<Object[]> measuredCavitiesByCode();

    /**
     * Distinct measured cavity numbers for a component, ascending — CAV-mode only ({@code cavity_no > 0}).
     * Feeds the SPC "CAV" filter dropdown so it lists every cavity of the mã linh kiện. LOTNO-mode
     * components (cavity_no = 0 only) yield an empty list, disabling the filter.
     */
    @Query(value = """
        SELECT DISTINCT m.cavity_no AS cav
        FROM iqc_measurements m
        JOIN iqc_lots l ON m.iqc_lot_id = l.id
        WHERE l.component_id = :componentId AND m.cavity_no > 0
        ORDER BY m.cavity_no
        """, nativeQuery = true)
    List<Integer> distinctCavitiesForComponent(@Param("componentId") Long componentId);

    /** CAV-mode lots whose inspection_date is in [start, nextStart).
     *  Cols: lot_id, code, insp_date, lot_no, etl_run_id, supplier_id. */
    @Query(value = """
        SELECT l.id AS lot_id, c.code AS code, l.inspection_date AS insp_date, l.lot_no AS lot_no,
               l.etl_run_id AS etl_run_id, l.supplier_id AS supplier_id
        FROM iqc_lots l
        JOIN components c ON l.component_id = c.id
        WHERE l.inspection_date >= :start AND l.inspection_date < :nextStart
          AND EXISTS (SELECT 1 FROM iqc_measurements m WHERE m.iqc_lot_id = l.id AND m.cavity_no > 0)
        """, nativeQuery = true)
    List<Object[]> cavLotsBetween(@Param("start") LocalDate start, @Param("nextStart") LocalDate nextStart);

    /** Distinct cavities measured per lot in [start, nextStart). Cols: lot_id, cav. */
    @Query(value = """
        SELECT DISTINCT m.iqc_lot_id AS lot_id, m.cavity_no AS cav
        FROM iqc_measurements m
        WHERE m.cavity_no > 0 AND m.inspection_date >= :start AND m.inspection_date < :nextStart
        """, nativeQuery = true)
    List<Object[]> measuredCavitiesByLotBetween(@Param("start") LocalDate start, @Param("nextStart") LocalDate nextStart);

    /**
     * All dimensions ever measured for a component, across ALL its lots — feeds the SPC dropdown so it
     * lists every position related to the mã linh kiện, not just the newest lot's. One row per
     * drawing_dim_id (a code may have multiple versioned ids; the caller dedups by dimension_code).
     * Cols: dim_id, code, nominal, tol_min, tol_max, unit, has_numeric (bool), has_pair (bool), dim_name.
     * has_pair uses the same min/max shape as the FE PAIR_RE. Native to dodge Postgres alias-casing.
     */
    @Query(value = """
        SELECT m.drawing_dim_id AS dim_id,
               dd.dimension_code AS code,
               dd.nominal        AS nominal,
               dd.tolerance_min  AS tol_min,
               dd.tolerance_max  AS tol_max,
               dd.unit           AS unit,
               bool_or(m.value IS NOT NULL)                              AS has_numeric,
               bool_or(m.value IS NULL AND m.value_text ~ :pairRe)       AS has_pair,
               (SELECT dr.dimension_name FROM iqc_dimension_results dr
                 WHERE dr.drawing_dim_id = m.drawing_dim_id AND dr.dimension_name IS NOT NULL
                 ORDER BY dr.id DESC LIMIT 1)                            AS dim_name
        FROM iqc_measurements m
        JOIN iqc_lots l           ON m.iqc_lot_id = l.id
        JOIN drawing_dimensions dd ON dd.id = m.drawing_dim_id
        WHERE l.component_id = :componentId
        GROUP BY m.drawing_dim_id, dd.dimension_code, dd.nominal, dd.tolerance_min, dd.tolerance_max, dd.unit
        """, nativeQuery = true)
    List<Object[]> measuredDimensionsForComponent(@Param("componentId") Long componentId,
                                                  @Param("pairRe") String pairRe);

    /** Distinct 'YYYY-MM' that have ≥1 CAV-mode lot — drives backfill. */
    @Query(value = """
        SELECT DISTINCT to_char(l.inspection_date, 'YYYY-MM') AS ym
        FROM iqc_lots l
        WHERE EXISTS (SELECT 1 FROM iqc_measurements m WHERE m.iqc_lot_id = l.id AND m.cavity_no > 0)
        """, nativeQuery = true)
    List<String> distinctMonthsWithCavLots();
}
