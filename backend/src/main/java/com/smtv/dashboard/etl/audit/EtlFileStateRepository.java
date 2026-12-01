package com.smtv.dashboard.etl.audit;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface EtlFileStateRepository extends JpaRepository<EtlFileState, Long> {
    Optional<EtlFileState> findByFilePath(String filePath);

    Optional<EtlFileState> findByDriveItemId(String driveItemId);

    @org.springframework.transaction.annotation.Transactional
    @org.springframework.data.jpa.repository.Modifying
    void deleteByDriveItemId(String driveItemId);
}
