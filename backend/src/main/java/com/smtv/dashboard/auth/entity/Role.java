package com.smtv.dashboard.auth.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;

@Entity
@Table(name = "roles")
public class Role {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 50)
    private String code;

    @Column(name = "name_vi", nullable = false, length = 100)
    private String nameVi;

    @Column(name = "name_ja", length = 100)
    private String nameJa;

    @Column(length = 500)
    private String description;

    @ElementCollection(fetch = FetchType.LAZY)
    @CollectionTable(name = "role_permissions", joinColumns = @JoinColumn(name = "role_id"))
    @Column(name = "permission_code", length = 60)
    private Set<String> permissionCodes = new LinkedHashSet<>();

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    // getters/setters
    public Long getId() { return id; }
    public String getCode() { return code; }
    public String getNameVi() { return nameVi; }
    public String getNameJa() { return nameJa; }
    public String getDescription() { return description; }
    public Instant getCreatedAt() { return createdAt; }
    public Set<String> getPermissionCodes() { return permissionCodes; }
    public void setPermissionCodes(Set<String> permissionCodes) { this.permissionCodes = permissionCodes; }

    public void setCode(String code) { this.code = code; }
    public void setNameVi(String nameVi) { this.nameVi = nameVi; }
    public void setNameJa(String nameJa) { this.nameJa = nameJa; }
    public void setDescription(String description) { this.description = description; }
}
