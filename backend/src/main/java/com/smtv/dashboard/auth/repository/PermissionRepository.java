package com.smtv.dashboard.auth.repository;

import com.smtv.dashboard.auth.entity.Permission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PermissionRepository extends JpaRepository<Permission, String> {
    List<Permission> findAllByOrderBySortOrderAsc();
}
