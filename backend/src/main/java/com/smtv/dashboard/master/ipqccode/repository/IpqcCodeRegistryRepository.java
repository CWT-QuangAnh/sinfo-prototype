package com.smtv.dashboard.master.ipqccode.repository;

import com.smtv.dashboard.master.ipqccode.entity.IpqcCodeRegistryEntry;
import com.smtv.dashboard.master.ipqccode.entity.IpqcCodeStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface IpqcCodeRegistryRepository extends JpaRepository<IpqcCodeRegistryEntry, Long> {

    String ACTIVE = " e.status = com.smtv.dashboard.master.ipqccode.entity.IpqcCodeStatus.ACTIVE ";
    String NORM = " REPLACE(LOWER(TRIM(e.code)), '-', '') = REPLACE(LOWER(TRIM(:code)), '-', '') ";

    /** ACTIVE registry entries for a machine, code-ordered — feeds the detail-screen "Mã bản vẽ" dropdown. */
    @Query("SELECT e FROM IpqcCodeRegistryEntry e WHERE" + ACTIVE + "AND e.machine = :machine ORDER BY e.code")
    List<IpqcCodeRegistryEntry> findActiveByMachineOrderByCode(@Param("machine") String machine);

    /**
     * True if any ingested IPQC lot references this {@code (code, machine)} — the delete guard. Matches by
     * the SAME normalized-code rule as the ingest gate (trimmed, case-/dash-insensitive) and is machine-
     * scoped. A registry entry with measurement lots must not be hard-deleted (it would vanish from the
     * dropdown and re-gate future ingest of that code). A bobin-scoped entry only guards the lots of
     * its own bobin; a null {@code bobin} guards every lot of the code.
     */
    @Query(value = """
        SELECT EXISTS(
            SELECT 1 FROM ipqc_lots l
            WHERE l.machine = :machine
              AND REPLACE(LOWER(TRIM(l.sku)), '-', '') = REPLACE(LOWER(TRIM(:code)), '-', '')
              AND (CAST(:bobin AS varchar) IS NULL
                   OR REPLACE(LOWER(TRIM(l.bobin_drawing_no)), '-', '')
                      = REPLACE(LOWER(TRIM(CAST(:bobin AS varchar))), '-', '')))
        """, nativeQuery = true)
    boolean isCodeReferencedByLots(@Param("code") String code, @Param("machine") String machine,
                                   @Param("bobin") String bobin);

    /** Every ACTIVE entry whose normalized code matches (trimmed, case-/dash-insensitive) AND whose
     *  machine equals the given machine — one per bobin. The ingest gate and the duplicate guard pick
     *  among them by bobin in Java. */
    @Query("SELECT e FROM IpqcCodeRegistryEntry e WHERE" + ACTIVE + "AND" + NORM + "AND e.machine = :machine")
    List<IpqcCodeRegistryEntry> findActiveByNormCodeAndMachine(@Param("code") String code,
                                                               @Param("machine") String machine);

    @Query(value = """
        SELECT e FROM IpqcCodeRegistryEntry e
        WHERE (:status IS NULL OR e.status = :status)
        AND (:machine IS NULL OR e.machine = :machine)
        AND (:q IS NULL
             OR LOWER(e.code)  LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(e.name)  LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(e.model) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(e.bobin) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """,
        countQuery = """
        SELECT COUNT(e) FROM IpqcCodeRegistryEntry e
        WHERE (:status IS NULL OR e.status = :status)
        AND (:machine IS NULL OR e.machine = :machine)
        AND (:q IS NULL
             OR LOWER(e.code)  LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(e.name)  LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(e.model) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(e.bobin) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """)
    Page<IpqcCodeRegistryEntry> search(@Param("status") IpqcCodeStatus status,
                                       @Param("q") String q,
                                       @Param("machine") String machine,
                                       Pageable pageable);
}
