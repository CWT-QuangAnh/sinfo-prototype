package com.smtv.dashboard.claim.repository;

import com.smtv.dashboard.claim.entity.CustomerComplaint;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ClaimRepository extends JpaRepository<CustomerComplaint, Long> {
    /** Idempotent upsert identity (path-independent). */
    Optional<CustomerComplaint> findByNaturalKey(String naturalKey);
    long countBySourceFilePath(String sourceFilePath);

    /** Sync delete: drop rows previously ingested from {@code path} whose natural key is no longer in
     *  the current parse (row deleted in Excel, or STT renumbered onto a new key), so the DB mirrors
     *  the workbook. Scoped to source_file_path — one year's workbook never touches another's rows. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM CustomerComplaint c WHERE c.sourceFilePath = :path AND c.naturalKey NOT IN :keys")
    int deleteBySourceFilePathAndNaturalKeyNotIn(@Param("path") String path,
                                                 @Param("keys") Collection<String> keys);

    /** Sync delete for a workbook whose table is now empty — every row was deleted in Excel. Separate
     *  method because JPQL {@code NOT IN ()} with an empty list is invalid SQL. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM CustomerComplaint c WHERE c.sourceFilePath = :path")
    int deleteBySourceFilePath(@Param("path") String path);

    @Query("""
        SELECT c.category AS category, COALESCE(SUM(c.occurrenceCount), 0) AS cnt
        FROM CustomerComplaint c
        WHERE c.occurredDate BETWEEN :from AND :to
        GROUP BY c.category""")
    List<ClaimCategoryCount> countByCategory(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("""
        SELECT COALESCE(SUM(c.occurrenceCount), 0)
        FROM CustomerComplaint c
        WHERE c.occurredDate BETWEEN :from AND :to""")
    long sumCounts(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("""
        SELECT c.customerName AS name, c.category AS category, COALESCE(SUM(c.occurrenceCount), 0) AS cnt
        FROM CustomerComplaint c
        WHERE c.occurredDate BETWEEN :from AND :to AND c.customerName IS NOT NULL
        GROUP BY c.customerName, c.category""")
    List<ClaimCustomerCount> activeCustomers(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query(value = """
        SELECT c FROM CustomerComplaint c
        ORDER BY c.occurredDate DESC NULLS LAST, c.stt ASC""",
        countQuery = "SELECT count(c) FROM CustomerComplaint c")
    Page<CustomerComplaint> pageAll(Pageable pageable);
}
