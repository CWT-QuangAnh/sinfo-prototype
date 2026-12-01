package com.smtv.dashboard.iqc.initialeval.repository;

import com.smtv.dashboard.iqc.initialeval.entity.IqcInitialEvalCavity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface IqcInitialEvalCavityRepository extends JpaRepository<IqcInitialEvalCavity, Long> {

    List<IqcInitialEvalCavity> findByItemIdInOrderByOrdinal(Collection<Long> itemIds);

    void deleteByItemIdIn(Collection<Long> itemIds);
}
