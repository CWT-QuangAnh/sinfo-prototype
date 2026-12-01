package com.smtv.dashboard.ph.repository;

import com.smtv.dashboard.ph.entity.PhReading;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PhReadingRepository extends JpaRepository<PhReading, Integer> {
    // snapshot is always id = 1; use findById(1)
}
