package com.smtv.dashboard.mold.cav.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * User-entered note ("lý do thiếu CAV") for one CAV-missing inspection event, keyed by the IQC lot id.
 * Lives in its own table so it survives the {@code iqc_cav_missing_event} snapshot being rewritten
 * every refresh; joined into the read model by lot id.
 */
@Entity
@Table(name = "iqc_cav_missing_note")
public class CavMissingNote {

    @Id
    @Column(name = "iqc_lot_id")
    private Long iqcLotId;

    @Column(name = "note", nullable = false)
    private String note;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Long getIqcLotId() { return iqcLotId; }
    public void setIqcLotId(Long v) { this.iqcLotId = v; }
    public String getNote() { return note; }
    public void setNote(String v) { this.note = v; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String v) { this.updatedBy = v; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant v) { this.updatedAt = v; }
}
