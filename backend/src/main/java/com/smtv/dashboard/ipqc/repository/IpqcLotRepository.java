package com.smtv.dashboard.ipqc.repository;

import com.smtv.dashboard.ipqc.entity.IpqcLot;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface IpqcLotRepository extends JpaRepository<IpqcLot, Long> {

    Optional<IpqcLot> findByMachineAndSkuAndInspectionDateAndShift(
        String machine, String sku, LocalDate inspectionDate, String shift);

    Optional<IpqcLot> findByMachineAndSkuAndInspectionDateAndShiftAndSeq(
        String machine, String sku, LocalDate inspectionDate, String shift, int seq);

    /** The ingest lookup — mirrors {@code uk_ipqc_lots}. machineNo is the component that keeps two
     *  machines running the same mã in the same shift apart; it is never null ("" when unknown), so
     *  this stays an equality match rather than degrading into a NULL comparison that never hits. */
    Optional<IpqcLot> findByMachineAndSkuAndInspectionDateAndShiftAndMachineNoAndSeq(
        String machine, String sku, LocalDate inspectionDate, String shift, String machineNo, int seq);

    /** The ingest lookup since V80 — mirrors {@code uk_ipqc_lots}, which added the bobin drawing so two
     *  PIN models sharing a pin drawing in one shift stay two phiếu. bobinDrawingNo is null on every
     *  non-PIN machine; Spring Data turns a null argument into {@code IS NULL}, matching the index's
     *  {@code COALESCE(bobin_drawing_no, '')} as long as callers never pass "" (they pass null). */
    Optional<IpqcLot> findByMachineAndSkuAndInspectionDateAndShiftAndMachineNoAndBobinDrawingNoAndSeq(
        String machine, String sku, LocalDate inspectionDate, String shift, String machineNo,
        String bobinDrawingNo, int seq);

    /**
     * Paginated lots filtered by optional machine / sku / model / date-range / result ("Đánh giá").
     * {@code model} splits a PIN pin-drawing shared by several models (one "Mã IPQC" entry per model).
     * {@code result} buckets (NOT mutually exclusive): OK ⇒ verdict=OK; NG ⇒ verdict=NG;
     * WARN ("Sát NG") ⇒ warnCount&gt;0 whatever the verdict.
     */
    @Query("""
        SELECT l FROM IpqcLot l
        WHERE (:machine IS NULL OR l.machine = :machine)
        AND (:sku IS NULL OR l.sku = :sku)
        AND (:model IS NULL OR l.model = :model)
        AND (CAST(:from AS date) IS NULL OR l.inspectionDate >= :from)
        AND (CAST(:to AS date) IS NULL OR l.inspectionDate <= :to)
        AND (:result IS NULL
             OR (:result = 'OK'   AND l.verdict = 'OK')
             OR (:result = 'NG'   AND l.verdict = 'NG')
             OR (:result = 'WARN' AND l.warnCount > 0))
        ORDER BY l.inspectionDate DESC, l.id DESC
        """)
    Page<IpqcLot> search(@Param("machine") String machine,
                         @Param("sku") String sku,
                         @Param("model") String model,
                         @Param("from") LocalDate from,
                         @Param("to") LocalDate to,
                         @Param("result") String result,
                         Pageable pageable);

    /** The wall tile's OK / Sát NG / NG trio. Counts are {@code null} when the range holds no lots. */
    interface VerdictCounts {
        Long getOkCount();
        Long getWarnCount();
        Long getNgCount();
    }

    /**
     * Verdict counts over an inspection-date range, using the SAME buckets as {@link #search} so the
     * wall and the detail screen's "Đánh giá" filter mean the same thing: warn counts a
     * near-tolerance lot whatever its verdict, so the three overlap and do not sum to the row count.
     *
     * <p>{@code machine} narrows to one machine tab (the /ipqc KPI cards) or is null for every
     * machine (the wall tile) — the same optional-machine shape {@link #search} uses, so both read
     * the same rows.
     */
    @Query("""
        SELECT SUM(CASE WHEN l.verdict = 'OK'  THEN 1 ELSE 0 END) AS okCount,
               SUM(CASE WHEN l.warnCount > 0   THEN 1 ELSE 0 END) AS warnCount,
               SUM(CASE WHEN l.verdict = 'NG'  THEN 1 ELSE 0 END) AS ngCount
        FROM IpqcLot l
        WHERE (:machine IS NULL OR l.machine = :machine)
        AND l.inspectionDate >= :from AND l.inspectionDate <= :to
        """)
    VerdictCounts countVerdicts(@Param("machine") String machine,
                                @Param("from") LocalDate from,
                                @Param("to") LocalDate to);

    /** One row per machine that holds at least one lot in the range. */
    interface MachineLotCount {
        String getMachine();
        long getLotCount();
    }

    /**
     * Measured lots per machine over an inspection-date range — the numerator of the wall's
     * per-machine progress bar. Machines with no lot are simply absent (the caller fills 0), so this
     * never invents a machine the plan does not list.
     */
    @Query("""
        SELECT l.machine AS machine, COUNT(l) AS lotCount
        FROM IpqcLot l
        WHERE l.inspectionDate >= :from AND l.inspectionDate <= :to
        GROUP BY l.machine
        """)
    List<MachineLotCount> countLotsByMachine(@Param("from") LocalDate from, @Param("to") LocalDate to);
}
