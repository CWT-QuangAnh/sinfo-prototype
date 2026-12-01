package com.smtv.dashboard.auth.repository;

import com.smtv.dashboard.auth.entity.Role;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface RoleRepository extends JpaRepository<Role, Long> {
    Optional<Role> findByCode(String code);

    /** Đọc tập mã quyền bằng MỘT query, để PermissionResolver (chạy trong JwtAuthFilter, ngoài
     *  mọi transaction, open-in-view=false) không chạm vào collection lazy của Role. */
    @Query("SELECT p FROM Role r JOIN r.permissionCodes p WHERE r.code = :code")
    List<String> findPermissionCodesByRoleCode(@Param("code") String code);
}
