package com.smtv.dashboard.mold.repository;

import com.smtv.dashboard.mold.entity.MoldRetiredLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MoldRetiredLogRepository extends JpaRepository<MoldRetiredLog, Long> {

    @Query(value = """
        SELECT * FROM mold_retired_log m
        WHERE (CAST(:ncc AS text) IS NULL OR m.supplier_name = CAST(:ncc AS text))
          AND (CAST(:q AS text) IS NULL
               OR LOWER(m.drawing_code) LIKE LOWER('%' || CAST(:q AS text) || '%')
               OR LOWER(m.part_name)    LIKE LOWER('%' || CAST(:q AS text) || '%'))
        ORDER BY m.drawing_code ASC, m.id ASC""",
        countQuery = """
        SELECT COUNT(*) FROM mold_retired_log m
        WHERE (CAST(:ncc AS text) IS NULL OR m.supplier_name = CAST(:ncc AS text))
          AND (CAST(:q AS text) IS NULL
               OR LOWER(m.drawing_code) LIKE LOWER('%' || CAST(:q AS text) || '%')
               OR LOWER(m.part_name)    LIKE LOWER('%' || CAST(:q AS text) || '%'))""",
        nativeQuery = true)
    Page<MoldRetiredLog> search(@Param("ncc") String ncc, @Param("q") String q, Pageable pageable);
}
