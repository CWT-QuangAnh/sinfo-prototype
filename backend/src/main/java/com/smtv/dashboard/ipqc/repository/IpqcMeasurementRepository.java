package com.smtv.dashboard.ipqc.repository;

import com.smtv.dashboard.ipqc.entity.IpqcMeasurement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;

public interface IpqcMeasurementRepository extends JpaRepository<IpqcMeasurement, Long> {

    List<IpqcMeasurement> findByItemIdOrderByReadingIndex(Long itemId);

    @Modifying
    @Transactional
    void deleteByItemIdIn(Collection<Long> itemIds);
}
