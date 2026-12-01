package com.smtv.dashboard.auth.service;

import com.smtv.dashboard.auth.dto.PermissionDto;
import com.smtv.dashboard.auth.dto.RoleMatrixDto;
import com.smtv.dashboard.auth.dto.RoleWithPermissionsDto;
import com.smtv.dashboard.auth.entity.Permission;
import com.smtv.dashboard.auth.entity.Role;
import com.smtv.dashboard.auth.repository.PermissionRepository;
import com.smtv.dashboard.auth.repository.RoleRepository;
import com.smtv.dashboard.auth.security.PermissionResolver;
import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.common.exception.InvalidEnumValueException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Đọc/ghi ma trận vai trò → quyền.
 *
 * <p>ADMIN không sửa được: nó nhận trọn catalog ngầm định từ {@link PermissionResolver}, và mọi
 * lệnh ghi lên nó bị từ chối. Đây là thứ đảm bảo không ai tự khoá mình ra khỏi hệ thống.
 */
@Service
public class RolePermissionService {

    private final RoleRepository roleRepo;
    private final PermissionRepository permissionRepo;
    private final PermissionResolver resolver;

    public RolePermissionService(RoleRepository roleRepo, PermissionRepository permissionRepo,
                                 PermissionResolver resolver) {
        this.roleRepo = roleRepo;
        this.permissionRepo = permissionRepo;
        this.resolver = resolver;
    }

    @Transactional(readOnly = true)
    public RoleMatrixDto matrix() {
        List<Permission> catalog = permissionRepo.findAllByOrderBySortOrderAsc();
        List<PermissionDto> perms = catalog.stream()
            .map(p -> new PermissionDto(p.getCode(), p.getNameVi(), p.getNameJa(),
                                        p.getGroupCode(), p.getSortOrder()))
            .toList();
        List<RoleWithPermissionsDto> roles = roleRepo.findAll().stream()
            .sorted(Comparator.comparing(Role::getId))
            .map(r -> toDto(r, catalog))
            .toList();
        return new RoleMatrixDto(perms, roles);
    }

    @Transactional
    public RoleWithPermissionsDto update(String roleCode, List<String> codes) {
        if (PermissionResolver.ADMIN.equals(roleCode)) {
            throw new BusinessException("ROLE_LOCKED", "error.role.locked",
                "ADMIN role permissions are fixed");
        }
        Role role = roleRepo.findByCode(roleCode)
            .orElseThrow(() -> new ResourceNotFoundException("Role", roleCode));

        List<Permission> catalog = permissionRepo.findAllByOrderBySortOrderAsc();
        Set<String> known = catalog.stream()
            .map(Permission::getCode).collect(java.util.stream.Collectors.toSet());
        for (String c : codes) {
            if (!known.contains(c)) throw new InvalidEnumValueException("codes", c);
        }

        role.setPermissionCodes(new LinkedHashSet<>(codes));
        roleRepo.save(role);
        // Cache của resolver giữ tập quyền cũ — không dọn thì thay đổi chỉ có hiệu lực sau khi
        // restart, đúng cái mà thiết kế muốn tránh.
        resolver.evict();
        return toDto(role, catalog);
    }

    private RoleWithPermissionsDto toDto(Role r, List<Permission> catalog) {
        boolean admin = PermissionResolver.ADMIN.equals(r.getCode());
        List<String> codes = admin
            ? catalog.stream().map(Permission::getCode).toList()
            : catalog.stream().map(Permission::getCode)
                     .filter(r.getPermissionCodes()::contains).toList();
        return new RoleWithPermissionsDto(r.getCode(), r.getNameVi(), r.getNameJa(), admin, codes);
    }
}
