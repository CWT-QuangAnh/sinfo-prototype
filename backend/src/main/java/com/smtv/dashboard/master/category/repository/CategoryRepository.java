package com.smtv.dashboard.master.category.repository;

import com.smtv.dashboard.master.category.entity.Category;
import com.smtv.dashboard.master.category.entity.CategoryStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface CategoryRepository extends JpaRepository<Category, Long> {

    Optional<Category> findByCode(String code);

    boolean existsByCodeAndStatus(String code, CategoryStatus status);

    /** Paginated search; {@code CAST(:q AS string)} guards the null-param Postgres {@code lower(bytea)} bug. */
    @Query("""
        SELECT c FROM Category c
        WHERE (:status IS NULL OR c.status = :status)
        AND (:q IS NULL OR LOWER(c.code) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(c.nameVi) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """)
    Page<Category> search(@Param("status") CategoryStatus status,
                          @Param("q") String q,
                          Pageable pageable);
}
