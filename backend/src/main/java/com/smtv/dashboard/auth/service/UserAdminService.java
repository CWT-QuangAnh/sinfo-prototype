package com.smtv.dashboard.auth.service;

import com.smtv.dashboard.auth.dto.AccountDto;
import com.smtv.dashboard.auth.dto.AccountRole;
import com.smtv.dashboard.auth.dto.CreateAccountRequest;
import com.smtv.dashboard.auth.entity.Role;
import com.smtv.dashboard.auth.entity.User;
import com.smtv.dashboard.auth.entity.UserStatus;
import com.smtv.dashboard.auth.repository.RoleRepository;
import com.smtv.dashboard.auth.repository.UserRepository;
import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.common.exception.DuplicateException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

/** Account management for admins: list/create/changeRole/setStatus/delete over {@code users}.
 *  A self-action guard (you cannot change-role/lock/delete your own account) is sufficient to
 *  prevent admin lockout — the last active admin can never be acted on except by themselves. */
@Service
public class UserAdminService {

    private final UserRepository userRepo;
    private final RoleRepository roleRepo;
    private final PasswordEncoder encoder;
    private final RefreshTokenService refreshTokens;

    public UserAdminService(UserRepository userRepo, RoleRepository roleRepo, PasswordEncoder encoder,
                            RefreshTokenService refreshTokens) {
        this.userRepo = userRepo;
        this.roleRepo = roleRepo;
        this.encoder = encoder;
        this.refreshTokens = refreshTokens;
    }

    @Transactional(readOnly = true)
    public List<AccountDto> list() {
        return userRepo.findAll().stream()
                .sorted(Comparator.comparing(User::getId))
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public AccountDto create(CreateAccountRequest req) {
        if (userRepo.existsByUsernameIgnoreCase(req.username())) {
            throw new DuplicateException("username", req.username());
        }
        if (userRepo.existsByEmailIgnoreCase(req.email())) {
            throw new DuplicateException("email", req.email());
        }
        Role role = resolveRole(req.role());
        User u = new User();
        u.setUsername(req.username());
        u.setFullName(req.fullName());
        u.setEmail(req.email());
        u.setRole(role);
        u.setPasswordHash(encoder.encode(req.password()));
        u.setStatus(UserStatus.ACTIVE);
        return toDto(userRepo.save(u));
    }

    @Transactional
    public AccountDto changeRole(Long id, String rawRole, Long actingUserId) {
        User u = require(id);
        guardNotSelf(id, actingUserId);
        u.setRole(resolveRole(rawRole));
        return toDto(userRepo.save(u));
    }

    @Transactional
    public AccountDto setStatus(Long id, String rawStatus, Long actingUserId) {
        User u = require(id);
        guardNotSelf(id, actingUserId);
        UserStatus status = Enums.parse(UserStatus.class, rawStatus, "status");
        // The admin lock/unlock control maps to ACTIVE/INACTIVE only. LOCKED is reserved for the
        // auto-lockout flow (failed-attempt brute-force protection) and is not settable here.
        if (status != UserStatus.ACTIVE && status != UserStatus.INACTIVE) {
            throw new BusinessException("ACCOUNT_STATUS_INVALID", "error.account.statusInvalid",
                    "status must be ACTIVE or INACTIVE");
        }
        u.setStatus(status);
        return toDto(userRepo.save(u));
    }

    /** Admin resets ANOTHER account's password (no old-password check — that is the self-service
     *  flow). Every existing session of the target is revoked so an old/stolen token cannot outlive
     *  the reset. Allowed on any account, including self (the acting admin is already authenticated). */
    @Transactional
    public AccountDto resetPassword(Long id, String newPassword) {
        User u = require(id);
        u.setPasswordHash(encoder.encode(newPassword));
        AccountDto dto = toDto(userRepo.save(u));
        refreshTokens.revokeAllForUser(id);
        return dto;
    }

    @Transactional
    public void delete(Long id, Long actingUserId) {
        require(id);
        guardNotSelf(id, actingUserId);
        userRepo.deleteById(id);
    }

    private void guardNotSelf(Long targetId, Long actingUserId) {
        if (targetId.equals(actingUserId)) {
            throw new BusinessException("ACCOUNT_SELF_ACTION", "error.account.selfAction",
                    "cannot modify your own account");
        }
    }

    private Role resolveRole(String raw) {
        AccountRole role = Enums.parse(AccountRole.class, raw, "role");
        return roleRepo.findByCode(role.name())
                .orElseThrow(() -> new ResourceNotFoundException("Role", role.name()));
    }

    private User require(Long id) {
        return userRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Account", id));
    }

    private AccountDto toDto(User u) {
        String code = u.getRole().getCode();
        return new AccountDto(u.getId(), u.getUsername(), u.getFullName(), u.getEmail(),
                code, "ADMIN".equals(code), u.getStatus().name(), u.getLastLoginAt());
    }
}
