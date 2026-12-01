package com.smtv.dashboard.mold.repository;

import com.smtv.dashboard.mold.entity.MoldRetiredSheetState;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface MoldRetiredSheetStateRepository extends JpaRepository<MoldRetiredSheetState, Long> {

    Optional<MoldRetiredSheetState> findBySourceFilePath(String sourceFilePath);
}
