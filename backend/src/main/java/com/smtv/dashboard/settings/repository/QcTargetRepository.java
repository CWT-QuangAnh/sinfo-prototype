package com.smtv.dashboard.settings.repository;

import com.smtv.dashboard.settings.entity.QcTarget;
import org.springframework.data.jpa.repository.JpaRepository;

public interface QcTargetRepository extends JpaRepository<QcTarget, Short> {
}
