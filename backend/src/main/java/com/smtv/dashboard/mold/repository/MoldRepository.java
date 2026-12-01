package com.smtv.dashboard.mold.repository;

import com.smtv.dashboard.mold.entity.MoldLifespan;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface MoldRepository extends JpaRepository<MoldLifespan, Long> {
    /** Idempotent upsert identity (path-independent). */
    Optional<MoldLifespan> findByNaturalKey(String naturalKey);
    long countBySourceFilePath(String sourceFilePath);

    /** Bulk-delete active molds whose natural key is not in the given set (sweep of vanished molds). */
    @Modifying(clearAutomatically = true)
    @Query("DELETE FROM MoldLifespan m WHERE m.naturalKey NOT IN :keys")
    int deleteByNaturalKeyNotIn(@Param("keys") Collection<String> keys);

    @Query("""
        SELECT m.status AS status, COUNT(m) AS cnt
        FROM MoldLifespan m
        GROUP BY m.status""")
    List<MoldStatusCount> countByStatus();

    /** Top molds by usage ratio desc; UNTRACKED rows have null ratio → excluded by the WHERE. */
    @Query("""
        SELECT m FROM MoldLifespan m
        WHERE m.usageRatio IS NOT NULL
        ORDER BY m.usageRatio DESC""")
    List<MoldLifespan> topByRatio(Pageable pageable);

    /** All molds with a computable ratio, ratio desc — feeds the lifecycle DTO's molds[] list. */
    @Query("""
        SELECT m FROM MoldLifespan m
        WHERE m.usageRatio IS NOT NULL
        ORDER BY m.usageRatio DESC""")
    List<MoldLifespan> withRatioDesc();

    @Query(value = """
        SELECT * FROM mold_lifespans m
        WHERE (CAST(:status AS text) IS NULL OR m.status = CAST(:status AS text))
          AND (CAST(:ncc AS text) IS NULL OR m.supplier_name = CAST(:ncc AS text))
          AND (CAST(:q AS text) IS NULL
               OR LOWER(m.drawing_code) LIKE LOWER('%' || CAST(:q AS text) || '%')
               OR LOWER(m.part_name)    LIKE LOWER('%' || CAST(:q AS text) || '%'))
        ORDER BY m.usage_ratio DESC NULLS LAST, m.drawing_code ASC""",
        countQuery = """
        SELECT COUNT(*) FROM mold_lifespans m
        WHERE (CAST(:status AS text) IS NULL OR m.status = CAST(:status AS text))
          AND (CAST(:ncc AS text) IS NULL OR m.supplier_name = CAST(:ncc AS text))
          AND (CAST(:q AS text) IS NULL
               OR LOWER(m.drawing_code) LIKE LOWER('%' || CAST(:q AS text) || '%')
               OR LOWER(m.part_name)    LIKE LOWER('%' || CAST(:q AS text) || '%'))""",
        nativeQuery = true)
    Page<MoldLifespan> search(@Param("status") String status, @Param("ncc") String ncc,
                              @Param("q") String q, Pageable pageable);
}
