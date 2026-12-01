package com.smtv.dashboard.mold.cav;

import com.smtv.dashboard.mold.cav.entity.CavMissingEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface CavMissingEventRepository extends JpaRepository<CavMissingEvent, Long> {

    List<CavMissingEvent> findByPeriodYmOrderByInspectionDateDescDrawingCodeAsc(String periodYm);

    boolean existsByPeriodYmAndFrozenTrue(String periodYm);

    @Modifying
    @Query("DELETE FROM CavMissingEvent e WHERE e.periodYm = :ym")
    void deleteByPeriodYm(@Param("ym") String ym);
}
