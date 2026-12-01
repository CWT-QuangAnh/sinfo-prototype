package com.smtv.dashboard.plan.entity;

import com.smtv.dashboard.plan.PlanVertical;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;
import java.time.LocalDate;

/** A user-written note against one Block-06 plan day, per vertical. (day, vertical) is the primary key
 *  — a plan day has no surrogate row anywhere else (the day list is computed on the fly), and IQC/OQC
 *  are explained separately because they run late for different reasons. */
@Entity
@Table(name = "plan_day_notes")
@IdClass(PlanDayNoteId.class)
public class PlanDayNote {

    @Id
    @Column(name = "day", nullable = false)
    private LocalDate day;

    @Id
    @Enumerated(EnumType.STRING)
    @Column(name = "vertical", nullable = false, length = 8)
    private PlanVertical vertical;

    @Column(name = "note", nullable = false, length = 2000)
    private String note;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(name = "version", nullable = false)
    private int version;

    protected PlanDayNote() {}

    public PlanDayNote(LocalDate day, PlanVertical vertical) {
        this.day = day;
        this.vertical = vertical;
    }

    @PrePersist
    @PreUpdate
    void stampUpdatedAt() { this.updatedAt = Instant.now(); }

    public LocalDate getDay() { return day; }
    public PlanVertical getVertical() { return vertical; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
    public Instant getUpdatedAt() { return updatedAt; }
}
