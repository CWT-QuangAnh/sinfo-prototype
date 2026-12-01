package com.smtv.dashboard.iqc.initialeval.repository;

import com.smtv.dashboard.iqc.initialeval.entity.IqcInitialEval;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface IqcInitialEvalRepository extends JpaRepository<IqcInitialEval, Long> {

    /** Idempotency anchor: one record per (supplier_name, drawing_no). */
    Optional<IqcInitialEval> findBySupplierNameAndDrawingNo(String supplierName, String drawingNo);

    /** Paged search: optional supplierId (exact FK) + drawingNo contains (case-insensitive). */
    @Query("SELECT e FROM IqcInitialEval e WHERE (:supplierId IS NULL OR e.supplierId = :supplierId) " +
           "AND UPPER(e.drawingNo) LIKE UPPER(CONCAT('%', :component, '%'))")
    Page<IqcInitialEval> search(@Param("supplierId") Long supplierId, @Param("component") String component, Pageable pageable);
}
