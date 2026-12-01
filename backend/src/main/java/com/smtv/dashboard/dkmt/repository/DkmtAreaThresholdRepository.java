package com.smtv.dashboard.dkmt.repository;

import com.smtv.dashboard.dkmt.entity.DkmtAreaThreshold;
import com.smtv.dashboard.dkmt.entity.Season;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DkmtAreaThresholdRepository extends JpaRepository<DkmtAreaThreshold, Long> {
    List<DkmtAreaThreshold> findBySeason(Season season);
    List<DkmtAreaThreshold> findByAreaId(Long areaId);
    Optional<DkmtAreaThreshold> findByAreaIdAndSeason(Long areaId, Season season);
}
