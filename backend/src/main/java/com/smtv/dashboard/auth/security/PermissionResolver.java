package com.smtv.dashboard.auth.security;

import com.smtv.dashboard.auth.entity.Permission;
import com.smtv.dashboard.auth.repository.PermissionRepository;
import com.smtv.dashboard.auth.repository.RoleRepository;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Ánh xạ role code → tập mã quyền, cho {@link JwtAuthFilter} cấp authority {@code PERM_*}.
 *
 * <p>Quyền cố ý KHÔNG nằm trong JWT: access token sống lâu, mà một thay đổi phân quyền phải có
 * hiệu lực ngay. Nên resolve mỗi request, có cache theo role code (tối đa 4 entry) và
 * {@link #evict()} khi ma trận được lưu.
 *
 * <p>ADMIN nhận trọn catalog ngầm định, không đọc {@code role_permissions} — nhờ vậy không thao
 * tác nào trên bảng đó khoá được admin ra khỏi hệ thống.
 */
@Component
public class PermissionResolver {

    public static final String ADMIN = "ADMIN";
    /** Tiền tố authority. Tách khỏi {@code ROLE_} để hai không gian tên không đụng nhau. */
    public static final String PREFIX = "PERM_";

    private final RoleRepository roleRepo;
    private final PermissionRepository permissionRepo;
    private final ConcurrentHashMap<String, Set<String>> byRole = new ConcurrentHashMap<>();
    private volatile List<String> catalog;

    public PermissionResolver(RoleRepository roleRepo, PermissionRepository permissionRepo) {
        this.roleRepo = roleRepo;
        this.permissionRepo = permissionRepo;
    }

    /** Toàn bộ mã quyền, theo thứ tự hiển thị (sort_order). */
    public List<String> catalog() {
        List<String> c = catalog;
        if (c == null) {
            c = permissionRepo.findAllByOrderBySortOrderAsc().stream().map(Permission::getCode).toList();
            catalog = c;
        }
        return c;
    }

    public Set<String> forRole(String roleCode) {
        if (roleCode == null) return Set.of();
        return byRole.computeIfAbsent(roleCode, this::load);
    }

    /** Gọi sau mỗi lần ghi ma trận. Xoá sạch thay vì xoá một entry: catalog và 4 vai trò là bé. */
    public void evict() {
        byRole.clear();
        catalog = null;
    }

    private Set<String> load(String roleCode) {
        if (ADMIN.equals(roleCode)) return Set.copyOf(catalog());
        return Set.copyOf(roleRepo.findPermissionCodesByRoleCode(roleCode));
    }
}
