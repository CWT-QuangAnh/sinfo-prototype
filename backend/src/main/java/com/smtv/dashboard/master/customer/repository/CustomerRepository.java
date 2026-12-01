package com.smtv.dashboard.master.customer.repository;

import com.smtv.dashboard.master.customer.entity.Customer;
import com.smtv.dashboard.master.customer.entity.CustomerStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface CustomerRepository extends JpaRepository<Customer, Long> {

    Optional<Customer> findByCode(String code);

    Optional<Customer> findByNameVi(String nameVi);

    /** Existence check that ignores case and trims whitespace on BOTH sides (the master row and the
     *  candidate), so a sheet's "Brother Industries " reuses an existing "brother industries" row. */
    @Query("SELECT c FROM Customer c WHERE LOWER(TRIM(c.code)) = LOWER(TRIM(:v))")
    Optional<Customer> findByCodeTrimIgnoreCase(@Param("v") String v);

    @Query("SELECT c FROM Customer c WHERE LOWER(TRIM(c.nameVi)) = LOWER(TRIM(:v))")
    Optional<Customer> findByNameViTrimIgnoreCase(@Param("v") String v);

    @Query("SELECT c FROM Customer c WHERE LOWER(TRIM(c.nameJa)) = LOWER(TRIM(:v))")
    Optional<Customer> findByNameJaTrimIgnoreCase(@Param("v") String v);

    /** Status-scoped code lookup. Code-uniqueness is a PARTIAL index (WHERE status = 'ACTIVE', see
     *  {@code V5__partial_unique_active_code.sql}), so an INACTIVE soft-deleted row may share a code
     *  with a live one; scoping to a status avoids binding to (or matching >1 of) those ghosts. */
    @Query("SELECT c FROM Customer c WHERE LOWER(TRIM(c.code)) = LOWER(TRIM(:v)) AND c.status = :status")
    Optional<Customer> findByCodeTrimIgnoreCaseAndStatus(@Param("v") String v, @Param("status") CustomerStatus status);

    boolean existsByCodeAndStatus(String code, CustomerStatus status);

    /**
     * True if any QC/master data references this customer (delete guard). Covers every table with a
     * {@code customer_id} FK, so a hard delete only ever removes a customer nothing is linked to.
     */
    @Query(value = """
        SELECT EXISTS(SELECT 1 FROM components          WHERE customer_id = :id)
            OR EXISTS(SELECT 1 FROM oqc_lots            WHERE customer_id = :id)
            OR EXISTS(SELECT 1 FROM customer_complaints WHERE customer_id = :id)
        """, nativeQuery = true)
    boolean isReferencedByAnyData(@Param("id") Long id);

    /**
     * Paginated search with optional {@code status} filter and optional keyword {@code q} that
     * matches {@code code} or {@code nameVi} (case-insensitive substring). A null parameter means
     * "no filter on this dimension", so soft-deleted (INACTIVE) rows are returned only when not
     * filtered out by {@code status}.
     */
    @Query("""
        SELECT c FROM Customer c
        WHERE (:status IS NULL OR c.status = :status)
        AND (:q IS NULL OR LOWER(c.code) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(c.nameVi) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """)
    Page<Customer> search(@Param("status") CustomerStatus status,
                          @Param("q") String q,
                          Pageable pageable);
}
