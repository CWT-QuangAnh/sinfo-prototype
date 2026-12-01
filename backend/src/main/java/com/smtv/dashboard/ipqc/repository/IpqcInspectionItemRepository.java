package com.smtv.dashboard.ipqc.repository;

import com.smtv.dashboard.ipqc.entity.IpqcInspectionItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

public interface IpqcInspectionItemRepository extends JpaRepository<IpqcInspectionItem, Long> {

    List<IpqcInspectionItem> findByLotIdOrderByOrdinal(Long lotId);

    @Modifying
    @Transactional
    void deleteByLotId(Long lotId);
}
