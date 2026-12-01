package com.smtv.dashboard.ipqc.repository;

import com.smtv.dashboard.ipqc.entity.IpqcMeasurement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

/** Cross-lot SPC pooling for IPQC. Native SQL is required: model/nominal/lsl/usl are
 *  nullable and the match must use IS NOT DISTINCT FROM (null-safe equality), which JPQL
 *  lacks. Selection only — grouping and Cp/Cpk are computed in Java via SpcStats. */
public interface IpqcSpcRepository extends JpaRepository<IpqcMeasurement, Long> {

    interface PooledMeasurementRow {
        Long getLotId();
        LocalDate getDate();
        String getShift();
        BigDecimal getValue();
    }

    @Query(value = """
        SELECT l.id AS lotId, l.inspection_date AS date, l.shift AS shift, m.value AS value
        FROM ipqc_measurements m
        JOIN ipqc_inspection_items it ON it.id = m.item_id
        JOIN ipqc_lots l              ON l.id  = it.lot_id
        WHERE l.machine = :machine
          AND l.sku     = :sku
          AND l.model  IS NOT DISTINCT FROM :model
          AND it.name  = :name
          AND it.item_type = 'dim'
          AND it.nominal IS NOT DISTINCT FROM :nominal
          AND it.lsl     IS NOT DISTINCT FROM :lsl
          AND it.usl     IS NOT DISTINCT FROM :usl
          AND l.inspection_date BETWEEN :from AND :to
        ORDER BY l.inspection_date, l.id, m.reading_index
        """, nativeQuery = true)
    List<PooledMeasurementRow> findPooled(@Param("machine") String machine,
                                          @Param("sku") String sku,
                                          @Param("model") String model,
                                          @Param("name") String name,
                                          @Param("nominal") BigDecimal nominal,
                                          @Param("lsl") BigDecimal lsl,
                                          @Param("usl") BigDecimal usl,
                                          @Param("from") LocalDate from,
                                          @Param("to") LocalDate to);

    /** One row per dim reading of the given lots, carrying the columns that make up an IPQC
     *  dimension's identity so the caller can bucket per (model, name, nominal, lsl, usl) in Java —
     *  the same key {@link #findPooled} matches on. Native for symmetry with findPooled; selection
     *  only, no computation. */
    interface HistoryRow {
        Long getLotId();
        LocalDate getDate();
        String getModel();
        String getName();
        BigDecimal getNominal();
        BigDecimal getLsl();
        BigDecimal getUsl();
        BigDecimal getValue();
    }

    @Query(value = """
        SELECT l.id AS lotId, l.inspection_date AS date, l.model AS model,
               it.name AS name, it.nominal AS nominal, it.lsl AS lsl, it.usl AS usl,
               m.value AS value
        FROM ipqc_measurements m
        JOIN ipqc_inspection_items it ON it.id = m.item_id
        JOIN ipqc_lots l              ON l.id  = it.lot_id
        WHERE l.id IN (:lotIds)
          AND it.item_type = 'dim'
        ORDER BY l.inspection_date, l.id, m.reading_index
        """, nativeQuery = true)
    List<HistoryRow> findHistory(@Param("lotIds") Collection<Long> lotIds);
}
