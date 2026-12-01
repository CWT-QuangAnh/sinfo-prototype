package com.smtv.dashboard.auth.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Một mã quyền trong catalog. Catalog do Flyway sở hữu (V73) — không có đường ghi từ ứng dụng. */
@Entity
@Table(name = "permissions")
public class Permission {

    @Id
    @Column(length = 60)
    private String code;

    @Column(name = "name_vi", nullable = false, length = 100)
    private String nameVi;

    @Column(name = "name_ja", nullable = false, length = 100)
    private String nameJa;

    @Column(name = "group_code", nullable = false, length = 30)
    private String groupCode;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    public String getCode() { return code; }
    public String getNameVi() { return nameVi; }
    public String getNameJa() { return nameJa; }
    public String getGroupCode() { return groupCode; }
    public int getSortOrder() { return sortOrder; }
}
