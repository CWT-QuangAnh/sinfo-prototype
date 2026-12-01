package com.smtv.dashboard.master.dimension.repository;

import com.smtv.dashboard.master.dimension.entity.DimensionStatus;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DrawingDimensionRepository extends JpaRepository<DrawingDimension, Long> {

    /** Existence check for the composite business key {@code (component_id, dimension_code, version)}. */
    boolean existsByComponentIdAndDimensionCodeAndVersion(Long componentId, String dimensionCode, String version);

    /**
     * Dimensions of a component, optionally narrowed by the business {@code version} label. Ordered
     * by {@code dimensionCode} for a stable response. {@code CAST(:version AS string)} guards the
     * null-param Postgres bug (consistent with the other master repositories' {@code :q} cast).
     */
    @Query("""
        SELECT d FROM DrawingDimension d
        WHERE d.componentId = :componentId
        AND (:version IS NULL OR d.version = CAST(:version AS string))
        ORDER BY d.dimensionCode ASC
        """)
    List<DrawingDimension> findByComponent(@Param("componentId") Long componentId,
                                           @Param("version") String version);

    /** First active spec for a dimension code (best-effort lookup used by the ETL spec resolver). */
    Optional<DrawingDimension> findFirstByDimensionCodeAndStatus(String dimensionCode, DimensionStatus status);

    /** Active dimension of a specific component, by code (IQC measurement FK resolution).
     *  Ordered by effectiveFrom DESC so the most-recently-effective active row wins when a component
     *  has multiple ACTIVE versions of the same dimension code. */
    Optional<DrawingDimension> findFirstByComponentIdAndDimensionCodeAndStatusOrderByEffectiveFromDesc(
        Long componentId, String dimensionCode, DimensionStatus status);

    /**
     * All versions of a dimension code for a given component, regardless of status.
     * Review #4: a dimension code can have multiple versioned drawing_dim ids; collecting all
     * versions allows historical lots (which reference older ids) to appear in the trend query.
     */
    List<DrawingDimension> findByComponentIdAndDimensionCode(Long componentId, String dimensionCode);
}
