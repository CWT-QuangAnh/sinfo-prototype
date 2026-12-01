package com.smtv.dashboard.iqc.repository;

import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.entity.IqcLotStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface IqcLotRepository extends JpaRepository<IqcLot, Long> {
    /** One inspection event per (component, inspection_date) — the upsert idempotency anchor. */
    Optional<IqcLot> findByComponentIdAndInspectionDate(Long componentId, LocalDate inspectionDate);

    long countBySourceFilePath(String sourceFilePath);

    /** Every lot ever ingested from this workbook, oldest id first. One workbook is one inspection
     *  event (QC confirmed a path is never reused for another day), so this normally yields 0 or 1;
     *  a longer list is legacy duplication left behind when an edited "Ngày KT" re-keyed the lot, and
     *  {@code IqcUpserter} prunes it on the next ingest. */
    List<IqcLot> findBySourceFilePathOrderByIdAsc(String sourceFilePath);

    /** Measured lots whose report_no matches any of the given arrival id_no values (link lookup). */
    List<IqcLot> findByReportNoIn(java.util.Collection<String> reportNos);

    /**
     * Paginated lots filtered by optional component / supplier / date-range / status / result.
     * Ordered inspection_date DESC then id DESC for a stable newest-first list.
     *
     * <p>{@code result} is the user-facing "Đánh giá" filter and is independent of {@code status} —
     * both AND together. Buckets (agreed with QC, NOT mutually exclusive): OK ⇒ status=OK; NG ⇒
     * status=NG; WARN ("Sát NG") ⇒ warnCount&gt;0 whatever the status — so a partly-NG lot that also
     * carries △ marks surfaces under both {@code result=NG} (if its status is NG) and {@code result=WARN}.
     */
    @Query("""
        SELECT l FROM IqcLot l
        WHERE (:componentId IS NULL OR l.componentId = :componentId)
        AND (:supplierId IS NULL OR l.supplierId = :supplierId)
        AND (CAST(:from AS date) IS NULL OR l.inspectionDate >= :from)
        AND (CAST(:to AS date) IS NULL OR l.inspectionDate <= :to)
        AND (:status IS NULL OR l.status = :status)
        AND (:result IS NULL
             OR (:result = 'OK'   AND l.status = com.smtv.dashboard.iqc.entity.IqcLotStatus.OK)
             OR (:result = 'NG'   AND l.status = com.smtv.dashboard.iqc.entity.IqcLotStatus.NG)
             OR (:result = 'WARN' AND l.warnCount > 0))
        AND (:type IS NULL OR l.inspectionMode = :type)
        ORDER BY l.inspectionDate DESC, l.id DESC
        """)
    Page<IqcLot> search(@Param("componentId") Long componentId,
                        @Param("supplierId") Long supplierId,
                        @Param("from") LocalDate from,
                        @Param("to") LocalDate to,
                        @Param("status") IqcLotStatus status,
                        @Param("result") String result,
                        @Param("type") String type,
                        Pageable pageable);

    @Query("""
        SELECT
          COUNT(l) AS planned,
          COALESCE(SUM(CASE WHEN l.status = com.smtv.dashboard.iqc.entity.IqcLotStatus.PENDING THEN 1 ELSE 0 END), 0) AS waiting,
          COALESCE(SUM(CASE WHEN l.status = com.smtv.dashboard.iqc.entity.IqcLotStatus.OK THEN 1 ELSE 0 END), 0) AS ok,
          COALESCE(SUM(CASE WHEN l.status = com.smtv.dashboard.iqc.entity.IqcLotStatus.NG THEN 1 ELSE 0 END), 0) AS ng,
          COALESCE(SUM(CASE WHEN l.status = com.smtv.dashboard.iqc.entity.IqcLotStatus.PARTIAL_OK THEN 1 ELSE 0 END), 0) AS partial,
          COALESCE(SUM(CASE WHEN l.warnCount > 0 THEN 1 ELSE 0 END), 0) AS warn
        FROM IqcLot l
        WHERE l.inspectionDate >= :from AND l.inspectionDate <= :to
        """)
    IqcSummaryCounts summaryCounts(@Param("from") LocalDate from, @Param("to") LocalDate to);
}
