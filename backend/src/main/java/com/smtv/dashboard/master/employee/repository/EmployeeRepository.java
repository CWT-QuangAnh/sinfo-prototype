package com.smtv.dashboard.master.employee.repository;

import com.smtv.dashboard.master.employee.entity.Employee;
import com.smtv.dashboard.master.employee.entity.EmployeeStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface EmployeeRepository extends JpaRepository<Employee, Long> {

    Optional<Employee> findByCode(String code);

    boolean existsByCodeAndStatus(String code, EmployeeStatus status);

    /** Paginated search matching {@code code} or {@code fullName}; {@code CAST(:q AS string)}
     * guards the null-param Postgres {@code lower(bytea)} bug. */
    @Query("""
        SELECT e FROM Employee e
        WHERE (:status IS NULL OR e.status = :status)
        AND (:q IS NULL OR LOWER(e.code) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(e.fullName) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """)
    Page<Employee> search(@Param("status") EmployeeStatus status,
                          @Param("q") String q,
                          Pageable pageable);
}
