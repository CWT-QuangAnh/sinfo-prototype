package com.smtv.dashboard.master.defecttype.repository;

import com.smtv.dashboard.master.defecttype.entity.CauseGroup;
import com.smtv.dashboard.master.defecttype.entity.DefectType;
import com.smtv.dashboard.master.defecttype.entity.DefectTypeStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface DefectTypeRepository extends JpaRepository<DefectType, Long> {

    Optional<DefectType> findByCode(String code);

    boolean existsByCodeAndStatus(String code, DefectTypeStatus status);

    /**
     * Paginated search adding a {@code causeGroup} filter on top of the reference status + keyword
     * filters. {@code CAST(:q AS string)} guards the null-param Postgres {@code lower(bytea)} bug.
     */
    @Query("""
        SELECT d FROM DefectType d
        WHERE (:status IS NULL OR d.status = :status)
        AND (:causeGroup IS NULL OR d.causeGroup = :causeGroup)
        AND (:q IS NULL OR LOWER(d.code) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))
             OR LOWER(d.nameVi) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')))
        """)
    Page<DefectType> search(@Param("status") DefectTypeStatus status,
                            @Param("causeGroup") CauseGroup causeGroup,
                            @Param("q") String q,
                            Pageable pageable);
}
