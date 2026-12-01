package com.smtv.dashboard.mold.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/** Gate state for the retired-log full-refresh: the SHA-256 of the last-applied 'KHUÔN HỦY' sheet,
 *  one row per source file path. {@code MoldRetiredLogWriter} skips the wholesale delete+reinsert when a
 *  re-ingest hashes to the stored value — so identical re-ingests (active-sheet edits, dev restarts)
 *  don't churn the archive log. Survives restarts because it lives in the DB, not memory. */
@Entity
@Table(name = "mold_retired_sheet_state")
public class MoldRetiredSheetState {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "source_file_path", nullable = false, length = 500) private String sourceFilePath;
    @Column(name = "content_hash", nullable = false, length = 64) private String contentHash;
    @Column(name = "row_count", nullable = false) private int rowCount;
    @Column(name = "refreshed_at", nullable = false) private Instant refreshedAt;

    @PrePersist @PreUpdate void onWrite() { refreshedAt = Instant.now(); }

    public Long getId() { return id; }
    public String getSourceFilePath() { return sourceFilePath; }
    public String getContentHash() { return contentHash; }
    public int getRowCount() { return rowCount; }
    public Instant getRefreshedAt() { return refreshedAt; }

    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setContentHash(String v) { this.contentHash = v; }
    public void setRowCount(int v) { this.rowCount = v; }
}
