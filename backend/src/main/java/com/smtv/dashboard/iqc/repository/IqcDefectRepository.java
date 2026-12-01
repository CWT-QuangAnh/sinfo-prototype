package com.smtv.dashboard.iqc.repository;

import com.smtv.dashboard.iqc.entity.IqcDefect;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface IqcDefectRepository extends JpaRepository<IqcDefect, Long> {
    List<IqcDefect> findByIqcLotId(Long iqcLotId);

    @Modifying
    @Query("DELETE FROM IqcDefect d WHERE d.iqcLotId = :lotId")
    int deleteByIqcLotId(@Param("lotId") Long lotId);
}
