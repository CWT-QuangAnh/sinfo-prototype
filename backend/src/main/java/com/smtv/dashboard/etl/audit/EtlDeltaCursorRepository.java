package com.smtv.dashboard.etl.audit;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface EtlDeltaCursorRepository extends JpaRepository<EtlDeltaCursor, EtlDeltaCursorId> {
    Optional<EtlDeltaCursor> findByProviderIdAndFolder(String providerId, String folder);
}
