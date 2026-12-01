package com.smtv.dashboard.iqc.initialeval.repository;

import com.smtv.dashboard.iqc.initialeval.entity.IqcInitialEvalItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface IqcInitialEvalItemRepository extends JpaRepository<IqcInitialEvalItem, Long> {

    List<IqcInitialEvalItem> findByEvalIdOrderByOrdinal(Long evalId);

    void deleteByEvalId(Long evalId);
}
