package com.smtv.dashboard.etl.upsert;

import com.smtv.dashboard.etl.source.RawReading;
import com.smtv.dashboard.etl.validate.ValidatedReading;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes one {@link ValidatedReading} idempotently, keyed by {@code (source_type, natural_key)}.
 * Unchanged content (same {@code sourceRowHash}) is a no-op, so re-parsing a file never duplicates
 * rows — the seam's core guarantee. The {@code uk_measurements_natural} index is the safety net.
 */
@Component
public class MeasurementUpserter {

    private final MeasurementRepository repo;

    public MeasurementUpserter(MeasurementRepository repo) {
        this.repo = repo;
    }

    @Transactional
    public UpsertResult upsert(ValidatedReading vr, Long etlRunId) {
        RawReading r = vr.raw();
        Measurement existing = repo
            .findBySourceTypeAndNaturalKey(r.sourceType(), r.naturalKey())
            .orElse(null);

        if (existing != null && existing.getSourceRowHash().equals(r.sourceRowHash())) {
            return UpsertResult.UNCHANGED;
        }

        Measurement m = existing != null ? existing : new Measurement();
        m.setSourceType(r.sourceType());
        m.setNaturalKey(r.naturalKey());
        m.setDrawingCode(r.drawingCode());
        m.setLotNo(r.lotNo());
        m.setDimensionCode(r.dimensionCode());
        m.setCavityNo(r.cavityNo());
        m.setMeasureSeq(r.measureSeq());
        m.setValue(r.value());
        m.setJudgment(vr.judgment());
        m.setMeasuredAt(r.measuredAt());
        m.setSourceFilePath(r.sourceFilePath());
        m.setSourceRowHash(r.sourceRowHash());
        m.setEtlRunId(etlRunId);
        repo.save(m);
        return existing != null ? UpsertResult.UPDATED : UpsertResult.INSERTED;
    }
}
