package com.smtv.dashboard.master.line.repository;

import com.smtv.dashboard.master.line.entity.Line;
import com.smtv.dashboard.master.line.entity.LineStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface LineRepository extends JpaRepository<Line, Long> {

    Optional<Line> findByCode(String code);

    boolean existsByCodeAndStatus(String code, LineStatus status);

    /** Paginated search; {@code CAST(:q AS string)} guards the null-param Postgres {@code lower(bytea)} bug. */
    @Query("""
        SELECT l FROM Line l
        WHERE (:status IS NULL OR l.status = :status)
        AND (:q IS NULL OR LOWER(l.code) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(l.nameVi) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """)
    Page<Line> search(@Param("status") LineStatus status,
                      @Param("q") String q,
                      Pageable pageable);
}
