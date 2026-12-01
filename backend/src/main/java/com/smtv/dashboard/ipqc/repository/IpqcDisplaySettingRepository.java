package com.smtv.dashboard.ipqc.repository;

import com.smtv.dashboard.ipqc.entity.IpqcDisplaySetting;
import org.springframework.data.jpa.repository.JpaRepository;

public interface IpqcDisplaySettingRepository extends JpaRepository<IpqcDisplaySetting, Short> {
    // singleton row seeded by V82; use findById((short) 1)
}
