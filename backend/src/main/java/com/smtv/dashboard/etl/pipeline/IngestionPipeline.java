package com.smtv.dashboard.etl.pipeline;

import com.smtv.dashboard.etl.audit.EtlRunRecorder;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.etl.source.IngestionSource;
import com.smtv.dashboard.etl.source.RawReading;
import com.smtv.dashboard.etl.spec.DimensionSpecResolver;
import com.smtv.dashboard.etl.upsert.MeasurementUpserter;
import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.etl.validate.ReadingValidator;
import com.smtv.dashboard.etl.validate.ValidatedReading;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

/**
 * Orchestrates one ingestion run over a single {@link IngestionSource}: read → validate (resolving
 * a spec when available, else fall back to symbol) → idempotent upsert → audit. This is the stable
 * core — only the {@code IngestionSource} differs per origin. A per-row failure is counted and the
 * run finishes PARTIAL rather than aborting, so one bad row never loses the rest of the file.
 */
@Service
public class IngestionPipeline {

    private static final Logger log = LoggerFactory.getLogger(IngestionPipeline.class);

    private final ReadingValidator validator;
    private final DimensionSpecResolver specResolver;
    private final MeasurementUpserter upserter;
    private final EtlRunRecorder recorder;

    public IngestionPipeline(ReadingValidator validator, DimensionSpecResolver specResolver,
                             MeasurementUpserter upserter, EtlRunRecorder recorder) {
        this.validator = validator;
        this.specResolver = specResolver;
        this.upserter = upserter;
        this.recorder = recorder;
    }

    public EtlRunSummary run(IngestionSource source, String triggerType, Long triggeredBy) {
        Long runId = recorder.open(source.filePath(), source.parserType(), triggerType, triggeredBy);
        int ok = 0, ng = 0, errors = 0;
        List<RawReading> readings;
        try {
            readings = source.read();
        } catch (Exception e) {
            log.error("ETL read failed for {}", source.filePath(), e);
            recorder.complete(runId, EtlRunStatus.FAILED, 0, 0, 0, 1, null, null);
            return new EtlRunSummary(runId, source.filePath(), source.parserType(),
                EtlRunStatus.FAILED, 0, 0, 0, 1, false);
        }

        for (RawReading r : readings) {
            try {
                ValidatedReading vr = validator.validate(r,
                    specResolver.resolve(r.drawingCode(), r.dimensionCode()).orElse(null));
                upserter.upsert(vr, runId);
                if (vr.judgment() == Judgment.NG) ng++; else ok++;
            } catch (Exception e) {
                errors++;
                log.warn("ETL row failed (key={}): {}", r.naturalKey(), e.getMessage());
            }
        }

        EtlRunStatus status = errors == 0 ? EtlRunStatus.SUCCESS
            : (ok + ng > 0 ? EtlRunStatus.PARTIAL : EtlRunStatus.FAILED);
        recorder.complete(runId, status, readings.size(), ok, ng, errors, fileHash(readings), null);
        return new EtlRunSummary(runId, source.filePath(), source.parserType(),
            status, readings.size(), ok, ng, errors, false);
    }

    /** Hash over all row hashes — the file-level fingerprint stored on {@code etl_file_state}. */
    private String fileHash(List<RawReading> readings) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            for (RawReading r : readings) {
                md.update(r.sourceRowHash().getBytes(StandardCharsets.UTF_8));
            }
            StringBuilder sb = new StringBuilder(64);
            for (byte b : md.digest()) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return null;
        }
    }
}
