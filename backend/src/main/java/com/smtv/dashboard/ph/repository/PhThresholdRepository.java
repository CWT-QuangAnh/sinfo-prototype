package com.smtv.dashboard.ph.repository;

import com.smtv.dashboard.ph.entity.PhThreshold;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PhThresholdRepository extends JpaRepository<PhThreshold, Short> {
    // singleton row seeded by V78; use findById((short) 1)
}
