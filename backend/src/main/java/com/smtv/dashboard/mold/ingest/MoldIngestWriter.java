package com.smtv.dashboard.mold.ingest;

import com.smtv.dashboard.mold.ingest.model.ParsedMoldFile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Atomic write of one mold ingest: upsert active molds, sweep the ones that left UPDATE MOLD, and
 *  full-refresh the retired log — all in ONE transaction so the DB is never left half-updated. */
@Component
public class MoldIngestWriter {

    private final MoldUpserter upserter;
    private final MoldRetiredLogWriter retiredWriter;

    public MoldIngestWriter(MoldUpserter upserter, MoldRetiredLogWriter retiredWriter) {
        this.upserter = upserter;
        this.retiredWriter = retiredWriter;
    }

    /** {@code retired} may be null (archive sheet missing/unreadable) — then the log is left untouched. */
    @Transactional
    public WriteStats write(ParsedMoldFile active, ParsedMoldFile retired, String path, Long runId) {
        MoldUpsertStats s = upserter.upsert(active, path, runId);
        int swept = upserter.sweepExcept(s.presentKeys());      // no-op if presentKeys empty (guard)
        MoldRetiredLogWriter.RefreshResult r = retired == null
            ? new MoldRetiredLogWriter.RefreshResult(0, MoldRetiredLogWriter.Outcome.NO_SHEET)
            : retiredWriter.refresh(retired, path, runId);       // gated: skips if content unchanged
        return new WriteStats(s.upserted(), s.skipped(), swept, r.rows(), r.outcome());
    }

    public record WriteStats(int upserted, int skipped, int swept, int retired,
                             MoldRetiredLogWriter.Outcome retiredOutcome) {}
}
