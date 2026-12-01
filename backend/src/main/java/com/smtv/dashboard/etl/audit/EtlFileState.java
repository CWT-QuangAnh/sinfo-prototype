package com.smtv.dashboard.etl.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/** Per-source file tracking (V6 {@code etl_file_state}): last hash for skip, fail streak, enabled. */
@Entity
@Table(name = "etl_file_state")
public class EtlFileState {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "file_path", nullable = false, length = 500)
    private String filePath;

    @Column(name = "parser_type", nullable = false, length = 50)
    private String parserType;

    @Column(name = "last_mtime")
    private Instant lastMtime;

    @Column(name = "last_size")
    private Long lastSize;

    @Column(name = "last_hash", length = 64)
    private String lastHash;

    @Column(name = "etag", length = 200)
    private String etag;

    @Column(name = "drive_item_id", length = 200)
    private String driveItemId;

    @Column(name = "last_processed_at")
    private Instant lastProcessedAt;

    @Column(name = "last_status", length = 20)
    private String lastStatus;

    @Column(name = "consecutive_fails", nullable = false)
    private int consecutiveFails = 0;

    @Column(nullable = false)
    private boolean enabled = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @PrePersist
    void onCreate() { if (createdAt == null) createdAt = Instant.now(); }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public Long getId() { return id; }
    public String getFilePath() { return filePath; }
    public String getParserType() { return parserType; }
    public Instant getLastMtime() { return lastMtime; }
    public Long getLastSize() { return lastSize; }
    public String getLastHash() { return lastHash; }
    public String getEtag() { return etag; }
    public String getDriveItemId() { return driveItemId; }
    public Instant getLastProcessedAt() { return lastProcessedAt; }
    public String getLastStatus() { return lastStatus; }
    public int getConsecutiveFails() { return consecutiveFails; }
    public boolean isEnabled() { return enabled; }

    public void setFilePath(String v) { this.filePath = v; }
    public void setParserType(String v) { this.parserType = v; }
    public void setLastMtime(Instant v) { this.lastMtime = v; }
    public void setLastSize(Long v) { this.lastSize = v; }
    public void setLastHash(String v) { this.lastHash = v; }
    public void setEtag(String v) { this.etag = v; }
    public void setDriveItemId(String v) { this.driveItemId = v; }
    public void setLastProcessedAt(Instant v) { this.lastProcessedAt = v; }
    public void setLastStatus(String v) { this.lastStatus = v; }
    public void setConsecutiveFails(int v) { this.consecutiveFails = v; }
    public void setEnabled(boolean v) { this.enabled = v; }
}
