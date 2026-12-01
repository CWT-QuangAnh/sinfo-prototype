package com.smtv.dashboard.btcl.repository;

import com.smtv.dashboard.btcl.entity.BtclIncident;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface BtclIncidentRepository extends JpaRepository<BtclIncident, Long> {

    Optional<BtclIncident> findByNaturalKey(String naturalKey);
    long countBySourceFilePath(String sourceFilePath);

    /** Sync delete: drop rows previously ingested from {@code path} whose natural key is no longer in
     *  the current parse (row deleted in Excel, or STT renumbered onto a new key), so the DB mirrors
     *  the workbook. Scoped to source_file_path AND to the tables actually read this run — a table
     *  whose header the parser could not locate keeps its rows. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
        DELETE FROM BtclIncident b
        WHERE b.sourceFilePath = :path AND b.type IN :types AND b.naturalKey NOT IN :keys""")
    int deleteStaleRows(@Param("path") String path, @Param("types") Collection<String> types,
                        @Param("keys") Collection<String> keys);

    /** Sync delete when the parse produced no rows at all — every row was deleted in Excel. Separate
     *  method because JPQL {@code NOT IN ()} with an empty list is invalid SQL. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM BtclIncident b WHERE b.sourceFilePath = :path AND b.type IN :types")
    int deleteAllRowsOfTables(@Param("path") String path, @Param("types") Collection<String> types);

    @Query("""
        SELECT b FROM BtclIncident b
        WHERE (:type IS NULL OR b.type = :type)
          AND (:supplier IS NULL OR b.supplierName = :supplier)
          AND (:category IS NULL OR b.defectCategory = :category)
          AND (:search IS NULL
               OR LOWER(b.partCode)   LIKE :search
               OR LOWER(b.defectName) LIKE :search)
        ORDER BY b.occurredOn DESC NULLS LAST, b.id DESC""")
    List<BtclIncident> search(@Param("type") String type,
                              @Param("supplier") String supplier,
                              @Param("category") String category,
                              @Param("search") String search);

    @Query("""
        SELECT b.defectCategory AS category, b.type AS type, COUNT(b) AS cnt
        FROM BtclIncident b
        GROUP BY b.defectCategory, b.type""")
    List<BtclCategoryTypeCount> countByCategoryAndType();

    /** Category/type counts scoped to a date window (the wall tile's current-month figures).
     *  Incidents with a null occurredOn fall outside the window and are excluded. */
    @Query("""
        SELECT b.defectCategory AS category, b.type AS type, COUNT(b) AS cnt
        FROM BtclIncident b
        WHERE b.occurredOn BETWEEN :from AND :to
        GROUP BY b.defectCategory, b.type""")
    List<BtclCategoryTypeCount> countByCategoryAndTypeInMonth(@Param("from") LocalDate from,
                                                             @Param("to") LocalDate to);

    @Query("SELECT MAX(b.occurredOn) FROM BtclIncident b WHERE b.type = :type")
    LocalDate maxOccurredOn(@Param("type") String type);

    @Query("""
        SELECT COUNT(b) FROM BtclIncident b
        WHERE b.type = :type AND b.occurredOn BETWEEN :from AND :to""")
    long countInMonth(@Param("type") String type,
                      @Param("from") LocalDate from, @Param("to") LocalDate to);
}
