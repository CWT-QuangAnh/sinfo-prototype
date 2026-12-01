package com.smtv.dashboard.master.oqcproduct.repository;

import com.smtv.dashboard.master.oqcproduct.entity.OqcProduct;
import com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface OqcProductRepository extends JpaRepository<OqcProduct, Long> {

    /** All rows in a given status — used to build the ACTIVE registry lookup for OQC lot display
     *  (component code / customer part / model / customer sourced from the registry, not the lot). */
    List<OqcProduct> findByStatus(OqcProductStatus status);

    // Duplicate guards use the SAME case-/dash-insensitive normalization as the ingest match below, so
    // registration rejects any variant that would collide with an existing ACTIVE row on lookup.
    String ACTIVE = " p.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE ";
    String NORM_COMP = " REPLACE(LOWER(TRIM(p.componentCode)), '-', '') = REPLACE(LOWER(TRIM(:v)), '-', '') ";
    String NORM_PART = " REPLACE(LOWER(TRIM(p.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(:v)), '-', '') ";

    @Query("SELECT COUNT(p) > 0 FROM OqcProduct p WHERE" + ACTIVE + "AND p.componentCode IS NOT NULL AND" + NORM_COMP)
    boolean existsActiveByComponentCode(@Param("v") String v);

    @Query("SELECT COUNT(p) > 0 FROM OqcProduct p WHERE" + ACTIVE + "AND p.customerPartCode IS NOT NULL AND" + NORM_PART)
    boolean existsActiveByCustomerPartCode(@Param("v") String v);

    @Query("SELECT COUNT(p) > 0 FROM OqcProduct p WHERE" + ACTIVE + "AND p.componentCode IS NOT NULL AND" + NORM_COMP + "AND p.id <> :id")
    boolean existsActiveByComponentCodeExcludingId(@Param("v") String v, @Param("id") Long id);

    @Query("SELECT COUNT(p) > 0 FROM OqcProduct p WHERE" + ACTIVE + "AND p.customerPartCode IS NOT NULL AND" + NORM_PART + "AND p.id <> :id")
    boolean existsActiveByCustomerPartCodeExcludingId(@Param("v") String v, @Param("id") Long id);

    /** Registry match on Mã linh kiện (↔ file K5). ACTIVE-scoped, trimmed, case- and dash-insensitive
     *  (the file often carries a formatting dash the admin omits when registering). Null v → empty. */
    @Query("SELECT p FROM OqcProduct p WHERE p.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE "
        + "AND p.componentCode IS NOT NULL "
        + "AND REPLACE(LOWER(TRIM(p.componentCode)), '-', '') = REPLACE(LOWER(TRIM(:v)), '-', '')")
    Optional<OqcProduct> findActiveByComponentCode(@Param("v") String v);

    /** Registry match on Mã phía KH (↔ file K4). ACTIVE-scoped, trimmed, case- and dash-insensitive
     *  (e.g. file "LY2144-001" matches a registered "LY2144001"). Null v → empty. */
    @Query("SELECT p FROM OqcProduct p WHERE p.status = com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus.ACTIVE "
        + "AND p.customerPartCode IS NOT NULL "
        + "AND REPLACE(LOWER(TRIM(p.customerPartCode)), '-', '') = REPLACE(LOWER(TRIM(:v)), '-', '')")
    Optional<OqcProduct> findActiveByCustomerPartCode(@Param("v") String v);

    /** Paginated search: optional status filter + optional keyword q (matches either code or name). */
    @Query("""
        SELECT p FROM OqcProduct p
        WHERE (:status IS NULL OR p.status = :status)
        AND (:q IS NULL
             OR LOWER(p.componentCode) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(p.customerPartCode) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(p.componentName) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """)
    Page<OqcProduct> search(@Param("status") OqcProductStatus status,
                            @Param("q") String q,
                            Pageable pageable);
}
