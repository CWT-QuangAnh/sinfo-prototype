package com.smtv.dashboard.oqc.repository;

import com.smtv.dashboard.oqc.entity.OqcMeasurement;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface OqcMeasurementRepository extends JpaRepository<OqcMeasurement, Long> {
    List<OqcMeasurement> findByOqcLotId(Long oqcLotId);

    /** Every sample of a whole set of lots in ONE query — the per-lot capability history on the Excel
     *  export needs each charted dimension across ~20 lots, which lot-by-lot would be an N+1. */
    List<OqcMeasurement> findByOqcLotIdIn(java.util.Collection<Long> oqcLotIds);

    long countByOqcLotId(Long oqcLotId);

    /** Recent numeric samples that resolved to a master dimension (value_text and unresolved rows
     *  excluded), newest inspection first, then newest insert-order (id DESC) as tiebreaker for exact
     *  save-order ("đo mới nhất"). The {@code drawing_dim_id IS NOT NULL} guard differs from IQC: OQC
     *  measurements link to a dimension only when the sheet item resolved, so the feed window must not
     *  be diluted by unresolved numeric rows that carry no dimension code/spec. The service de-dups to
     *  one row per (lot, dimension). */
    @Query("SELECT m FROM OqcMeasurement m WHERE m.value IS NOT NULL AND m.drawingDimId IS NOT NULL "
         + "ORDER BY m.inspectionDate DESC, m.id DESC")
    List<OqcMeasurement> findRecentNumeric(Pageable pageable);

    /** Recent numeric samples (resolved to a dimension) whose inspection_date is in [from, to]
     *  (inclusive), newest inspection first then newest insert-order. The lot-card service de-dups these
     *  seeds to one per (component, dimension code) so the wall shows the MONTH's positions aggregated
     *  across lots, not per-lot duplicates. Mirrors {@code IqcMeasurementRepository.findRecentNumericBetween}. */
    @Query("SELECT m FROM OqcMeasurement m WHERE m.value IS NOT NULL AND m.drawingDimId IS NOT NULL "
         + "AND m.inspectionDate >= :from AND m.inspectionDate <= :to "
         + "ORDER BY m.inspectionDate DESC, m.id DESC")
    List<OqcMeasurement> findRecentNumericBetween(@Param("from") java.time.LocalDate from,
                                                  @Param("to") java.time.LocalDate to,
                                                  Pageable pageable);

    /** Distinct 'YYYY-MM' with ≥1 numeric measurement, newest first — resolves the wall's blank-month
     *  fallback to the latest month that actually has measured data (mirrors IqcMeasurementRepository). */
    @Query(value = "SELECT DISTINCT to_char(inspection_date, 'YYYY-MM') AS ym FROM oqc_measurements "
        + "WHERE value IS NOT NULL ORDER BY ym DESC", nativeQuery = true)
    List<String> distinctMeasurementMonths();

    /**
     * Deletes all measurements belonging to the given lot.
     *
     * <p>Partition-scan note: this JPQL DELETE omits the partition key (inspection_date), so
     * PostgreSQL scans ALL partitions. Acceptable at the current 13-partition count; revisit if the
     * partition set grows to multiple years.
     */
    @Modifying
    @Query("DELETE FROM OqcMeasurement m WHERE m.oqcLotId = :lotId")
    int deleteByOqcLotId(@Param("lotId") Long lotId);
}
