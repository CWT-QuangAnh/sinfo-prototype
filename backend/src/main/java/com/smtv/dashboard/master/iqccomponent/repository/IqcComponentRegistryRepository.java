package com.smtv.dashboard.master.iqccomponent.repository;

import com.smtv.dashboard.master.iqccomponent.entity.IqcComponentRegistryEntry;
import com.smtv.dashboard.master.iqccomponent.entity.IqcComponentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface IqcComponentRegistryRepository extends JpaRepository<IqcComponentRegistryEntry, Long> {

    String ACTIVE = " e.status = com.smtv.dashboard.master.iqccomponent.entity.IqcComponentStatus.ACTIVE ";
    String NORM = " REPLACE(LOWER(TRIM(e.code)), '-', '') = REPLACE(LOWER(TRIM(:v)), '-', '') ";

    /** Ingest gate: true when an ACTIVE entry's code matches (trimmed, case-/dash-insensitive) AND the
     *  given supplier is in that entry's NCC list. Null/blank code or null supplier → false. */
    @Query("SELECT COUNT(e) > 0 FROM IqcComponentRegistryEntry e JOIN e.supplierIds s WHERE"
        + ACTIVE
        + "AND REPLACE(LOWER(TRIM(e.code)), '-', '') = REPLACE(LOWER(TRIM(:code)), '-', '') "
        + "AND s = :supplierId")
    boolean existsActiveByNormCodeAndSupplierId(@Param("code") String code, @Param("supplierId") Long supplierId);

    @Query("SELECT COUNT(e) > 0 FROM IqcComponentRegistryEntry e WHERE" + ACTIVE + "AND" + NORM)
    boolean existsActiveByCode(@Param("v") String v);

    @Query("SELECT COUNT(e) > 0 FROM IqcComponentRegistryEntry e WHERE" + ACTIVE + "AND" + NORM + "AND e.id <> :id")
    boolean existsActiveByCodeExcludingId(@Param("v") String v, @Param("id") Long id);

    /** DISTINCT + explicit count: an entry linked to N suppliers joins to N rows, so without them a
     *  multi-NCC entry would duplicate in the page and inflate the total. When :supplierId is null the
     *  LEFT JOIN keeps entries with no supplier links (they still fail an s = :supplierId filter). */
    @Query(value = """
        SELECT DISTINCT e FROM IqcComponentRegistryEntry e
        LEFT JOIN e.supplierIds s
        WHERE (:status IS NULL OR e.status = :status)
        AND (:q IS NULL
             OR LOWER(e.code) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(e.name) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        AND (:supplierId IS NULL OR s = :supplierId)
        """,
        countQuery = """
        SELECT COUNT(DISTINCT e) FROM IqcComponentRegistryEntry e
        LEFT JOIN e.supplierIds s
        WHERE (:status IS NULL OR e.status = :status)
        AND (:q IS NULL
             OR LOWER(e.code) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(e.name) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        AND (:supplierId IS NULL OR s = :supplierId)
        """)
    Page<IqcComponentRegistryEntry> search(@Param("status") IqcComponentStatus status,
                                           @Param("q") String q,
                                           @Param("supplierId") Long supplierId,
                                           Pageable pageable);
}
