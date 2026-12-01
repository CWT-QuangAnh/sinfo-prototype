package com.smtv.dashboard.etl.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;

public interface EtlRunLogRepository extends JpaRepository<EtlRunLog, Long> {

    /**
     * History with optional filters (null = no filter on that dimension), newest first.
     * Mirrors the {@code CustomerRepository.search} null-guard idiom.
     */
    @Query("""
        SELECT r FROM EtlRunLog r
        WHERE (CAST(:filePath AS string) IS NULL OR r.filePath = :filePath)
          AND (:status IS NULL OR r.status = :status)
          AND (CAST(:from AS timestamp) IS NULL OR r.startedAt >= :from)
          AND (CAST(:to AS timestamp) IS NULL OR r.startedAt <= :to)
        ORDER BY r.startedAt DESC
        """)
    Page<EtlRunLog> search(@Param("filePath") String filePath,
                           @Param("status") EtlRunStatus status,
                           @Param("from") Instant from,
                           @Param("to") Instant to,
                           Pageable pageable);
}
