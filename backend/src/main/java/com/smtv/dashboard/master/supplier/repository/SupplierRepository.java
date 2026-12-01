package com.smtv.dashboard.master.supplier.repository;

import com.smtv.dashboard.master.supplier.entity.Supplier;
import com.smtv.dashboard.master.supplier.entity.SupplierStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface SupplierRepository extends JpaRepository<Supplier, Long> {

    Optional<Supplier> findByCode(String code);

    Optional<Supplier> findByNameVi(String nameVi);

    boolean existsByCodeAndStatus(String code, SupplierStatus status);

    /**
     * True if any QC/master data references this supplier (delete guard). Covers every table with a
     * {@code supplier_id} column — including {@code iqc_arrivals}, which has no DB-level FK constraint,
     * and {@code iqc_component_registry_suppliers}, whose FK is {@code ON DELETE CASCADE} (so without
     * this check a hard delete would silently strip a registry entry's supplier link, possibly dropping
     * the entry below its ≥1-supplier invariant and stopping ingest for that code). A hard delete only
     * ever removes a supplier nothing is linked to.
     */
    @Query(value = """
        SELECT EXISTS(SELECT 1 FROM components                     WHERE supplier_id = :id)
            OR EXISTS(SELECT 1 FROM iqc_lots                       WHERE supplier_id = :id)
            OR EXISTS(SELECT 1 FROM iqc_arrivals                   WHERE supplier_id = :id)
            OR EXISTS(SELECT 1 FROM iqc_initial_eval               WHERE supplier_id = :id)
            OR EXISTS(SELECT 1 FROM mold_lifespans                 WHERE supplier_id = :id)
            OR EXISTS(SELECT 1 FROM btcl_incident                  WHERE supplier_id = :id)
            OR EXISTS(SELECT 1 FROM iqc_component_registry_suppliers WHERE supplier_id = :id)
        """, nativeQuery = true)
    boolean isReferencedByAnyData(@Param("id") Long id);

    /** Trim + case-insensitive lookups, so a sheet's "  MBV " reconciles with an existing "MBV"
     *  master row instead of provisioning a duplicate. Used by {@link
     *  com.smtv.dashboard.master.supplier.service.SupplierResolver}. */
    @Query("SELECT s FROM Supplier s WHERE LOWER(TRIM(s.code)) = LOWER(TRIM(:v))")
    Optional<Supplier> findByCodeTrimIgnoreCase(@Param("v") String v);

    @Query("SELECT s FROM Supplier s WHERE LOWER(TRIM(s.nameVi)) = LOWER(TRIM(:v))")
    Optional<Supplier> findByNameViTrimIgnoreCase(@Param("v") String v);

    @Query("SELECT s FROM Supplier s WHERE LOWER(TRIM(s.nameJa)) = LOWER(TRIM(:v))")
    Optional<Supplier> findByNameJaTrimIgnoreCase(@Param("v") String v);

    /** Status-scoped code lookup. Code-uniqueness is a PARTIAL index (WHERE status = 'ACTIVE', see
     *  {@code V5__partial_unique_active_code.sql}), so an INACTIVE soft-deleted row may share a code
     *  with a live one; scoping to a status avoids binding to (or matching >1 of) those ghosts. */
    @Query("SELECT s FROM Supplier s WHERE LOWER(TRIM(s.code)) = LOWER(TRIM(:v)) AND s.status = :status")
    Optional<Supplier> findByCodeTrimIgnoreCaseAndStatus(@Param("v") String v, @Param("status") SupplierStatus status);

    /**
     * Paginated search with optional {@code status} filter and keyword {@code q} (matches
     * {@code code} or {@code nameVi}, case-insensitive substring). The {@code CAST(:q AS string)}
     * is required: a null {@code :q} would otherwise bind as {@code bytea} and break {@code LOWER}
     * on Postgres (SQLState 42883).
     */
    @Query("""
        SELECT s FROM Supplier s
        WHERE (:status IS NULL OR s.status = :status)
        AND (:q IS NULL OR LOWER(s.code) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(s.nameVi) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """)
    Page<Supplier> search(@Param("status") SupplierStatus status,
                          @Param("q") String q,
                          Pageable pageable);
}
