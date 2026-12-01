package com.smtv.dashboard.mold.repository;

import com.smtv.dashboard.mold.entity.MoldDisplaySetting;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MoldDisplaySettingRepository extends JpaRepository<MoldDisplaySetting, Short> {
    // singleton row seeded by V78; use findById((short) 1)
}
