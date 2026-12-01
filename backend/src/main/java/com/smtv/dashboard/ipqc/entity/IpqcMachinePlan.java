package com.smtv.dashboard.ipqc.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "ipqc_machine_plan")
public class IpqcMachinePlan {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "plan_month", nullable = false, length = 7)
    private String planMonth;

    @Column(name = "machine", nullable = false, length = 8)
    private String machine;

    @Column(name = "planned_count", nullable = false)
    private int plannedCount;

    @Column(name = "actual_count", nullable = false)
    private int actualCount;

    @Column(name = "source_file_path", length = 500)
    private String sourceFilePath;

    @Column(name = "imported_at", nullable = false)
    private Instant importedAt;

    public Long getId() { return id; }
    public String getPlanMonth() { return planMonth; }
    public String getMachine() { return machine; }
    public int getPlannedCount() { return plannedCount; }
    public int getActualCount() { return actualCount; }
    public String getSourceFilePath() { return sourceFilePath; }
    public Instant getImportedAt() { return importedAt; }

    public void setPlanMonth(String v) { this.planMonth = v; }
    public void setMachine(String v) { this.machine = v; }
    public void setPlannedCount(int v) { this.plannedCount = v; }
    public void setActualCount(int v) { this.actualCount = v; }
    public void setSourceFilePath(String v) { this.sourceFilePath = v; }
    public void setImportedAt(Instant v) { this.importedAt = v; }
}
