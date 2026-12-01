package com.smtv.dashboard.etl.audit;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "etl_delta_cursor")
@IdClass(EtlDeltaCursorId.class)
public class EtlDeltaCursor {

    @Id @Column(name = "provider_id", length = 20, nullable = false)
    private String providerId;

    @Id @Column(name = "folder", length = 500, nullable = false)
    private String folder;

    @Column(name = "folder_item_id", length = 200, nullable = false)
    private String folderItemId;

    @Column(name = "delta_link", nullable = false, columnDefinition = "text")
    private String deltaLink;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public EtlDeltaCursor() {}
    public EtlDeltaCursor(String providerId, String folder, String folderItemId, String deltaLink) {
        this.providerId = providerId;
        this.folder = folder;
        this.folderItemId = folderItemId;
        this.deltaLink = deltaLink;
    }

    @PrePersist @PreUpdate void touch() { this.updatedAt = Instant.now(); }

    public String getProviderId() { return providerId; }
    public String getFolder() { return folder; }
    public String getFolderItemId() { return folderItemId; }
    public void setFolderItemId(String v) { this.folderItemId = v; }
    public String getDeltaLink() { return deltaLink; }
    public void setDeltaLink(String v) { this.deltaLink = v; }
}
