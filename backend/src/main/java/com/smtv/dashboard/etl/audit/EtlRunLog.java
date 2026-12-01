package com.smtv.dashboard.etl.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/** One row per pipeline run (V6 {@code etl_run_logs}). {@code errorsJson} holds per-row failures. */
@Entity
@Table(name = "etl_run_logs")
public class EtlRunLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "file_path", nullable = false, length = 500)
    private String filePath;

    @Column(name = "parser_type", nullable = false, length = 50)
    private String parserType;

    @Column(name = "trigger_type", nullable = false, length = 20)
    private String triggerType;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    @Column(name = "duration_ms")
    private Integer durationMs;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EtlRunStatus status;

    @Column(name = "row_count", nullable = false)
    private int rowCount = 0;

    @Column(name = "ok_count", nullable = false)
    private int okCount = 0;

    @Column(name = "ng_count", nullable = false)
    private int ngCount = 0;

    @Column(name = "error_count", nullable = false)
    private int errorCount = 0;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "errors_json", columnDefinition = "jsonb")
    private String errorsJson;

    @Column(name = "triggered_by")
    private Long triggeredBy;

    @Column(name = "trace_id", length = 36)
    private String traceId;

    public Long getId() { return id; }
    public String getFilePath() { return filePath; }
    public String getParserType() { return parserType; }
    public String getTriggerType() { return triggerType; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getFinishedAt() { return finishedAt; }
    public Integer getDurationMs() { return durationMs; }
    public EtlRunStatus getStatus() { return status; }
    public int getRowCount() { return rowCount; }
    public int getOkCount() { return okCount; }
    public int getNgCount() { return ngCount; }
    public int getErrorCount() { return errorCount; }
    public String getErrorsJson() { return errorsJson; }
    public Long getTriggeredBy() { return triggeredBy; }
    public String getTraceId() { return traceId; }

    public void setFilePath(String v) { this.filePath = v; }
    public void setParserType(String v) { this.parserType = v; }
    public void setTriggerType(String v) { this.triggerType = v; }
    public void setStartedAt(Instant v) { this.startedAt = v; }
    public void setFinishedAt(Instant v) { this.finishedAt = v; }
    public void setDurationMs(Integer v) { this.durationMs = v; }
    public void setStatus(EtlRunStatus v) { this.status = v; }
    public void setRowCount(int v) { this.rowCount = v; }
    public void setOkCount(int v) { this.okCount = v; }
    public void setNgCount(int v) { this.ngCount = v; }
    public void setErrorCount(int v) { this.errorCount = v; }
    public void setErrorsJson(String v) { this.errorsJson = v; }
    public void setTriggeredBy(Long v) { this.triggeredBy = v; }
    public void setTraceId(String v) { this.traceId = v; }
}
