package com.smtv.dashboard.oqc.repository;

import com.smtv.dashboard.oqc.entity.OqcLotItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface OqcLotItemRepository extends JpaRepository<OqcLotItem, Long> {
    /** Sheet order. Ordered by source_row (the unique per-item key) — seq can repeat across an
     *  A-merge, but source_row order is sheet order, so the returned seq column is non-decreasing. */
    List<OqcLotItem> findByOqcLotIdOrderBySourceRow(Long oqcLotId);

    @Modifying
    @Query("DELETE FROM OqcLotItem i WHERE i.oqcLotId = :lotId")
    int deleteByOqcLotId(@Param("lotId") Long lotId);
}
