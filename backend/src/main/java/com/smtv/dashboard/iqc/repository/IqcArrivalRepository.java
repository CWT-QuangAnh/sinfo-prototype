package com.smtv.dashboard.iqc.repository;

import com.smtv.dashboard.iqc.entity.IqcArrival;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface IqcArrivalRepository extends JpaRepository<IqcArrival, Long> {

    Optional<IqcArrival> findBySourceMonthAndStt(String sourceMonth, int stt);

    /** Sync delete: drop rows of this month previously ingested from {@code path} whose STT is no longer
     *  in the current parse — the line was deleted in Excel, or it is a blank-STT line whose POSITIONAL
     *  synthetic STT (800_000 + Excel row index, see parser-mapping §7.4) shifted when a row was inserted
     *  above it. Without this the upsert-only path leaves both copies and KẾ HOẠCH drifts up forever.
     *  Scoped to (source_month, source_file_path): STT is unique only within a month, and path-scoping
     *  keeps two workbooks that resolve to the same month (a stray "- Copy" in the polled folder) from
     *  deleting each other's rows. Callers MUST pass a non-empty {@code stts} — an empty parse is a
     *  broken read, not an emptied month. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM IqcArrival a WHERE a.sourceMonth = :month AND a.sourceFilePath = :path "
        + "AND a.stt NOT IN :stts")
    int deleteBySourceMonthAndPathAndSttNotIn(@Param("month") String month, @Param("path") String path,
                                              @Param("stts") Collection<Integer> stts);

    /** "Ngày hàng về" for a measured lot: actual_receive_date of an arrival line that matches the lot by
     *  EITHER of two independent bridges —
     *   (1) all three keys: drawing_code = the lot's component code (iqc_arrivals.component_id is
     *       unpopulated in real data, so the code is the only usable component identity), supplier_id, and
     *       "Ngày yêu cầu nhận kết quả đo" (required_date) EXACTLY equal to the lot's inspection_date; OR
     *   (2) the direct serial link id_no = the lot's report_no (the soft link V10 documents).
     *  The two bridges never disagree on the date in real data, so ORing them only widens coverage. Rows
     *  without an actual receive date are excluded (goods not yet arrived); earliest first for a stable
     *  pick. */
    @Query("""
        SELECT a.actualReceiveDate FROM IqcArrival a
        WHERE a.actualReceiveDate IS NOT NULL
          AND (
                (a.drawingCode = :componentCode AND a.supplierId = :supplierId
                   AND a.requiredDate = :inspectionDate)
             OR (:reportNo IS NOT NULL AND a.idNo = :reportNo)
          )
        ORDER BY a.actualReceiveDate ASC
        """)
    List<LocalDate> findArrivalReceiveDates(@Param("componentCode") String componentCode,
                                            @Param("supplierId") Long supplierId,
                                            @Param("inspectionDate") LocalDate inspectionDate,
                                            @Param("reportNo") String reportNo);

    /** Distinct arrival months ("2026-05"), newest first — drives the wall's "latest month with data"
     *  fallback when no month is requested (mirrors IPQC's resolveMonth). */
    @Query("SELECT DISTINCT a.sourceMonth FROM IqcArrival a ORDER BY a.sourceMonth DESC")
    List<String> findDistinctMonths();

    /** Plan count per day: DISTINCT arrival UNITS (dedup_key) grouped by required_date
     *  ("Ngày yêu cầu nhận kết quả đo"). BETWEEN excludes null required_date. Drives Block-06.
     *
     *  <p>A day counts only the rows that live in ITS OWN month's workbook
     *  ({@code source_month} = the month of required_date). A lot received in the previous month
     *  whose required_date spills into this one sits in the PREVIOUS file and is therefore absent
     *  from this month's sheet — counting it would make the tile impossible to reconcile against
     *  the workbook. Note the match is per ROW against that row's day, not against a single
     *  requested month: the Wall's rolling window crosses month boundaries, so each day must be
     *  read from the file of the month containing that day. */
    @Query("""
        SELECT a.requiredDate AS day, COUNT(DISTINCT a.dedupKey) AS count FROM IqcArrival a
        WHERE a.requiredDate BETWEEN :from AND :to
          AND a.sourceMonth = FUNCTION('to_char', a.requiredDate, 'YYYY-MM')
        GROUP BY a.requiredDate
        """)
    List<IqcDayCount> countByRequiredDateGrouped(@Param("from") LocalDate from,
                                                 @Param("to") LocalDate to);

    /** Done count per day: DISTINCT arrival UNITS (dedup_key) that carry a result
     *  ("Chất lượng" = OK or NG), grouped by required_date. Mirrors {@link #countByRequiredDateGrouped}
     *  with a quality gate so Block-06 IQC done is the measured subset of plan (done &le; plan per day).
     *  Carries the same own-month gate — without it a carry-over lot could be counted done but not
     *  planned, and done would exceed plan. */
    @Query("""
        SELECT a.requiredDate AS day, COUNT(DISTINCT a.dedupKey) AS count FROM IqcArrival a
        WHERE a.requiredDate BETWEEN :from AND :to
          AND a.sourceMonth = FUNCTION('to_char', a.requiredDate, 'YYYY-MM')
          AND a.quality IN ('OK', 'NG')
        GROUP BY a.requiredDate
        """)
    List<IqcDayCount> countDoneByRequiredDateGrouped(@Param("from") LocalDate from,
                                                     @Param("to") LocalDate to);

    /** In-progress count per day: DISTINCT arrival UNITS whose "Chất lượng" is CHECKING (Đang Ktra),
     *  grouped by required_date. Deliberately disjoint from {@link #countDoneByRequiredDateGrouped}
     *  — the two partition the same column, so done + inProgress &le; plan always holds. Same
     *  own-month gate as plan/done. */
    @Query("""
        SELECT a.requiredDate AS day, COUNT(DISTINCT a.dedupKey) AS count FROM IqcArrival a
        WHERE a.requiredDate BETWEEN :from AND :to
          AND a.sourceMonth = FUNCTION('to_char', a.requiredDate, 'YYYY-MM')
          AND a.quality = 'CHECKING'
        GROUP BY a.requiredDate
        """)
    List<IqcDayCount> countInProgressByRequiredDateGrouped(@Param("from") LocalDate from,
                                                           @Param("to") LocalDate to);

    /** The arrival lines behind one day of Block-06 IQC, same day column AND same own-month gate as
     *  {@link #countByRequiredDateGrouped} — the drill-down must list exactly the population the
     *  number counts. Returns every line; the caller collapses them by dedup_key so the list is one
     *  row per COUNTED unit (the count is COUNT DISTINCT dedup_key).
     *  Ordered by stt so the list reads in the same order as the source workbook. */
    @Query("""
        SELECT a FROM IqcArrival a
        WHERE a.requiredDate = :requiredDate
          AND a.sourceMonth = FUNCTION('to_char', a.requiredDate, 'YYYY-MM')
        ORDER BY a.stt ASC
        """)
    List<IqcArrival> findByRequiredDateOrderBySttAsc(@Param("requiredDate") LocalDate requiredDate);

    @Query("""
        SELECT a FROM IqcArrival a
        WHERE (:month IS NULL OR a.sourceMonth = :month)
          AND (:supplierId IS NULL OR a.supplierId = :supplierId)
          AND (:componentId IS NULL OR a.componentId = :componentId)
          AND (:quality IS NULL OR a.quality = :quality)
        ORDER BY a.stt ASC
        """)
    Page<IqcArrival> search(@Param("month") String month,
                            @Param("supplierId") Long supplierId,
                            @Param("componentId") Long componentId,
                            @Param("quality") String quality,
                            Pageable pageable);

    /** KH tháng / OK / NG for the wall tile — all DISTINCT dedup_key:
     *  planned = units whose "Ngày nhận kế hoạch" (plan_receive_date) is present;
     *  ok / ng  = units by the "Chất lượng" column (quality), NO qc_confirm gate. */
    @Query("""
        SELECT
          COUNT(DISTINCT CASE WHEN a.planReceiveDate IS NOT NULL THEN a.dedupKey END) AS planned,
          COUNT(DISTINCT CASE WHEN a.quality = 'OK' THEN a.dedupKey END) AS ok,
          COUNT(DISTINCT CASE WHEN a.quality = 'NG' THEN a.dedupKey END) AS ng
        FROM IqcArrival a
        WHERE a.sourceMonth = :month
        """)
    IqcArrivalSummaryCounts summaryForMonth(@Param("month") String month);

    /** Plan-to-date side of the wall IQC tile, per required_date in [from, to] with the SAME own-month
     *  gate as {@link #countByRequiredDateGrouped} — so Σplanned over the rows is exactly Block-06's
     *  Σplan for those dates. done mirrors {@link #countDoneByRequiredDateGrouped}; ng is the subset
     *  of done with any NG line, so ok = done − ng never counts a unit twice. */
    @Query("""
        SELECT COUNT(DISTINCT a.dedupKey) AS planned,
               COUNT(DISTINCT CASE WHEN a.quality IN ('OK', 'NG') THEN a.dedupKey END) AS done,
               COUNT(DISTINCT CASE WHEN a.quality = 'NG' THEN a.dedupKey END) AS ng
        FROM IqcArrival a
        WHERE a.requiredDate BETWEEN :from AND :to
          AND a.sourceMonth = FUNCTION('to_char', a.requiredDate, 'YYYY-MM')
        GROUP BY a.requiredDate
        """)
    List<IqcArrivalDayCounts> countsByRequiredDate(@Param("from") LocalDate from,
                                                   @Param("to") LocalDate to);

    /** Wall IQC tile KẾ HOẠCH numerator: DISTINCT units of {@code month}'s workbook whose
     *  "Ngày thực tế nhận" (actual_receive_date) falls in [from, to] — lots physically received to
     *  date. Independent of the OK/NG/Chờ KT split, which stays on required_date. */
    @Query("""
        SELECT COUNT(DISTINCT a.dedupKey) FROM IqcArrival a
        WHERE a.sourceMonth = :month
          AND a.actualReceiveDate BETWEEN :from AND :to
        """)
    long countReceived(@Param("month") String month, @Param("from") LocalDate from,
                       @Param("to") LocalDate to);
}
