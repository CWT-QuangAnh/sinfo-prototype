package com.smtv.dashboard.master.component.repository;

import com.smtv.dashboard.master.component.entity.Component;
import com.smtv.dashboard.master.component.entity.ComponentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ComponentRepository extends JpaRepository<Component, Long> {

    Optional<Component> findByCode(String code);

    boolean existsByCodeAndStatus(String code, ComponentStatus status);

    /**
     * ACTIVE components whose NORMALIZED code (lower/trim/dash-stripped) matches an ACTIVE
     * {@code iqc_component_registry} entry — the source for the IQC "Mã linh kiện" filter, which must
     * show the IQC whitelist rather than every auto-provisioned component (OQC-provisioned rows never
     * enter the registry). The normalization mirrors {@code IqcComponentRegistryRepository}'s gate
     * expression exactly so the dropdown and the ingest gate agree on identity.
     */
    @Query("""
        SELECT c FROM Component c
        WHERE c.status = com.smtv.dashboard.master.component.entity.ComponentStatus.ACTIVE
        AND EXISTS (
            SELECT 1 FROM com.smtv.dashboard.master.iqccomponent.entity.IqcComponentRegistryEntry e
            WHERE e.status = com.smtv.dashboard.master.iqccomponent.entity.IqcComponentStatus.ACTIVE
            AND REPLACE(LOWER(TRIM(e.code)), '-', '') = REPLACE(LOWER(TRIM(c.code)), '-', ''))
        ORDER BY c.code
        """)
    List<Component> findIqcWhitelisted();

    /**
     * Paginated search adding {@code supplierId}/{@code categoryId}/{@code customerId} FK filters on
     * top of the reference status + keyword filters. {@code CAST(:q AS string)} guards the
     * null-param Postgres {@code lower(bytea)} bug.
     */
    @Query("""
        SELECT c FROM Component c
        WHERE (:status IS NULL OR c.status = :status)
        AND (:supplierId IS NULL OR c.supplierId = :supplierId)
        AND (:categoryId IS NULL OR c.categoryId = :categoryId)
        AND (:customerId IS NULL OR c.customerId = :customerId)
        AND (:q IS NULL OR LOWER(c.code) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(c.nameVi) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """)
    Page<Component> search(@Param("status") ComponentStatus status,
                           @Param("supplierId") Long supplierId,
                           @Param("categoryId") Long categoryId,
                           @Param("customerId") Long customerId,
                           @Param("q") String q,
                           Pageable pageable);
}
