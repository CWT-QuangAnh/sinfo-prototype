package com.smtv.dashboard.etl.upsert;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface MeasurementRepository extends JpaRepository<Measurement, Long> {

    Optional<Measurement> findBySourceTypeAndNaturalKey(String sourceType, String naturalKey);

    long countBySourceType(String sourceType);
}
