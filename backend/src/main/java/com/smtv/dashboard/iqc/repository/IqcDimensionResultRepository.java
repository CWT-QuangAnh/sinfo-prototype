package com.smtv.dashboard.iqc.repository;

import com.smtv.dashboard.iqc.entity.IqcDimensionResult;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface IqcDimensionResultRepository extends JpaRepository<IqcDimensionResult, Long> {
    List<IqcDimensionResult> findByIqcLotId(Long iqcLotId);

    /** Per-lot graded windows for one dimension across many lots — batched so SPC avoids an N+1. */
    @Query("SELECT d FROM IqcDimensionResult d WHERE d.iqcLotId IN :lotIds AND d.drawingDimId IN :dimIds")
    List<IqcDimensionResult> findByLotIdsAndDimIds(@Param("lotIds") java.util.Collection<Long> lotIds,
                                                   @Param("dimIds") java.util.Collection<Long> dimIds);

    @Modifying
    @Query("DELETE FROM IqcDimensionResult d WHERE d.iqcLotId = :lotId")
    int deleteByIqcLotId(@Param("lotId") Long lotId);

    /** Other lots whose window for this dimension was graded from master (not read from their file). */
    @Query("""
        SELECT DISTINCT d.iqcLotId FROM IqcDimensionResult d
         WHERE d.drawingDimId = :dimId
           AND d.toleranceSource = com.smtv.dashboard.iqc.entity.ToleranceSource.MASTER
           AND d.iqcLotId <> :excludeLotId""")
    List<Long> findLotIdsGradedByMaster(@Param("dimId") Long dimId, @Param("excludeLotId") Long excludeLotId);
}
