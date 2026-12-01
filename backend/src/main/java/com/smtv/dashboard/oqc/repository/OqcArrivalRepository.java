package com.smtv.dashboard.oqc.repository;

import com.smtv.dashboard.oqc.entity.OqcArrival;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface OqcArrivalRepository extends JpaRepository<OqcArrival, Long> {

    /** plannedCount: dated plan lines within a month. */
    long countByProDateBetween(LocalDate from, LocalDate to);

    /** OK/NG count from File 1 "KẾT QUẢ", per plan row, within a month — drives the wall tile. */
    long countByProDateBetweenAndKetQua(LocalDate from, LocalDate to, String ketQua);

    long countBySourceFilePath(String sourceFilePath);

    /** File-1 KẾT QUẢ ("OK"/"NG"/null) of the arrival matching a lot by Mã linh kiện + date, used to
     *  derive the lot detail status (kept in sync with {@code OqcLotRepository.searchWithArrivalStatus}).
     *  The lot's {@code part_no} (K4) and the arrival's {@code drawing_no} live in different code spaces,
     *  so they meet through the {@code oqc_products} registry with case-/dash-insensitive normalization.
     *  {@code proDate} is the lot's inspection_date. MAX keeps the result scalar; null when no row matches
     *  (→ caller maps to PENDING). */
    @Query("SELECT MAX(a.ketQua) FROM OqcArrival a, com.smtv.dashboard.master.oqcproduct.entity.OqcProduct op "
        + "WHERE op.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE "
        + "AND REPLACE(LOWER(TRIM(op.componentCode)), '-', '') = REPLACE(LOWER(TRIM(a.drawingNo)), '-', '') "
        + "AND REPLACE(LOWER(TRIM(op.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(:partNo)), '-', '') "
        + "AND a.proDate = :proDate")
    String findKetQua(@Param("partNo") String partNo, @Param("proDate") LocalDate proDate);

    /** Idempotent upsert identity. natural_key is path-INDEPENDENT, so re-ingesting the same plan
     *  line under any source_file_path updates the one row in place (no collision, no double-count). */
    Optional<OqcArrival> findByNaturalKey(String naturalKey);

    /** Sync delete: remove rows previously ingested from {@code path} whose natural key is no longer in
     *  the current parse (Excel row removed, or shifted to a new positional key) so the DB mirrors the
     *  file exactly. Scoped to source_file_path so re-ingesting one month's file never touches another.
     *  Callers MUST pass a non-empty {@code keys} (an empty parse must not be read as "delete all"). */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM OqcArrival a WHERE a.sourceFilePath = :path AND a.naturalKey NOT IN :keys")
    int deleteBySourceFilePathAndNaturalKeyNotIn(@Param("path") String path, @Param("keys") Collection<String> keys);

    /** Plan rows grouped by Pro.date within [from, to] — one row per day that has any plan. */
    @Query("SELECT a.proDate AS day, COUNT(a) AS count FROM OqcArrival a " +
           "WHERE a.proDate BETWEEN :from AND :to GROUP BY a.proDate")
    List<OqcDayCount> countByProDateGrouped(@Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Done count per day: plan rows that carry a result ("KẾT QUẢ" = OK or NG), grouped by Pro.date.
     *  Mirrors {@link #countByProDateGrouped} with a result gate so Block-06 OQC done is the measured
     *  subset of plan (done &le; plan per day). */
    @Query("SELECT a.proDate AS day, COUNT(a) AS count FROM OqcArrival a " +
           "WHERE a.proDate BETWEEN :from AND :to AND a.ketQua IN ('OK', 'NG') GROUP BY a.proDate")
    List<OqcDayCount> countDoneByProDateGrouped(@Param("from") LocalDate from, @Param("to") LocalDate to);

    /** The plan rows behind one day of Block-06 OQC — same day column and same population as
     *  {@link #countByProDateGrouped} (which counts rows, not distinct keys, so no collapsing here).
     *  Ordered by id so the list reads in ingest (= workbook) order. */
    List<OqcArrival> findByProDateOrderByIdAsc(LocalDate proDate);

    /** In-progress count per day: plan rows whose "KẾT QUẢ" is CHECKING (Đang Ktra), grouped by
     *  Pro.date. Disjoint from {@link #countDoneByProDateGrouped} — see that method. */
    @Query("SELECT a.proDate AS day, COUNT(a) AS count FROM OqcArrival a " +
           "WHERE a.proDate BETWEEN :from AND :to AND a.ketQua = 'CHECKING' GROUP BY a.proDate")
    List<OqcDayCount> countInProgressByProDateGrouped(@Param("from") LocalDate from, @Param("to") LocalDate to);
}
