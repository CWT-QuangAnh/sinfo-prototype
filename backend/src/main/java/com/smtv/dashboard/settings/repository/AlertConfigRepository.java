package com.smtv.dashboard.settings.repository;

import com.smtv.dashboard.settings.entity.AlertConfig;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AlertConfigRepository extends JpaRepository<AlertConfig, Short> {
}
