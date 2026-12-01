package com.smtv.dashboard.etl.audit;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "etl_drive_folder")
public class EtlDriveFolder {

    @Id @Column(name = "drive_item_id", length = 200)
    private String driveItemId;

    @Column(name = "parent_id", length = 200)
    private String parentId;

    @Column(name = "name", length = 400, nullable = false)
    private String name;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public EtlDriveFolder() {}
    public EtlDriveFolder(String driveItemId, String parentId, String name) {
        this.driveItemId = driveItemId;
        this.parentId = parentId;
        this.name = name;
    }

    @PrePersist @PreUpdate void touch() { this.updatedAt = Instant.now(); }

    public String getDriveItemId() { return driveItemId; }
    public String getParentId() { return parentId; }
    public void setParentId(String v) { this.parentId = v; }
    public String getName() { return name; }
    public void setName(String v) { this.name = v; }
}
