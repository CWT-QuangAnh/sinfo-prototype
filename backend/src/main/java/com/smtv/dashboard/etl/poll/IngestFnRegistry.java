package com.smtv.dashboard.etl.poll;

import com.smtv.dashboard.btcl.ingest.BtclIngestionService;
import com.smtv.dashboard.claim.ingest.ClaimIngestionService;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.ipqc.ingest.IpqcResultIngestionService;
import com.smtv.dashboard.ipqc.plan.IpqcPlanIngestionService;
import com.smtv.dashboard.iqc.ingest.IqcArrivalIngestionService;
import com.smtv.dashboard.iqc.ingest.IqcIngestionService;
import com.smtv.dashboard.iqc.initialeval.ingest.IqcInitialEvalIngestionService;
import com.smtv.dashboard.mold.ingest.MoldIngestionService;
import com.smtv.dashboard.oqc.ingest.OqcArrivalIngestionService;
import com.smtv.dashboard.ph.ingest.PhIngestionService;
import com.smtv.dashboard.oqc.ingest.OqcIngestionService;
import org.springframework.stereotype.Component;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

/** Maps a source key to the vertical ingest function that handles it. The keys here MUST match the
 *  keys under {@code smtv.etl.sources} in config. Each function returns the run's {@link EtlRunStatus}
 *  so the poller knows success directly (no audit-table lookup). {@code customer-ncc} reads the shared
 *  "Thông tin khách hàng và NCC" workbook ONCE and runs both the Claim and BTCL parsers; IPQC needs a
 *  temp-file adapter (its service takes a {@code File}). */
@Component
public class IngestFnRegistry {

    private final Map<String, IngestFn> fns = new HashMap<>();

    public IngestFnRegistry(OqcArrivalIngestionService oqcArrival,
                            OqcIngestionService oqcMeasurement,
                            IqcArrivalIngestionService iqcArrival,
                            IqcIngestionService iqcMeasurement,
                            MoldIngestionService mold,
                            ClaimIngestionService claim,
                            BtclIngestionService btcl,
                            IpqcPlanIngestionService ipqcPlan,
                            IpqcResultIngestionService ipqcResult,
                            PhIngestionService ph,
                            IqcInitialEvalIngestionService iqcInitialEval) {
        fns.put("oqc-arrival", (b, p, t, by) -> oqcArrival.ingest(b, p, t, by).status());
        fns.put("oqc-meas", (b, p, t, by) -> oqcMeasurement.ingestMeasurementFile(b, p, t, by).status());
        fns.put("iqc-arrival", (b, p, t, by) -> iqcArrival.ingest(b, p, t, by).status());
        fns.put("iqc-meas", (b, p, t, by) -> iqcMeasurement.ingestMeasurementFile(b, p, t, by).status());
        fns.put("mold", (b, p, t, by) -> mold.ingest(b, p, t, by).status());
        fns.put("ph", (b, p, t, by) -> ph.ingest(b, p, t, by).status());
        // claim + btcl read the SAME workbook → ONE source, fetched once, both parsers run.
        // FAILED if either parser failed (so the file is retried until both succeed).
        fns.put("customer-ncc", (b, p, t, by) -> {
            EtlRunStatus claimStatus = claim.ingest(b, p, t, by).status();
            EtlRunStatus btclStatus = btcl.ingest(b, p, t, by).status();
            return (claimStatus == EtlRunStatus.FAILED || btclStatus == EtlRunStatus.FAILED)
                ? EtlRunStatus.FAILED : EtlRunStatus.SUCCESS;
        });
        fns.put("ipqc-plan", (b, p, t, by) -> ingestViaTempFile(ipqcPlan, b));
        fns.put("ipqc-result", (b, p, t, by) -> ipqcResult.ingest(b, p, t, by).status());
        // initial-eval (新規部品検査成績書): the service returns the saved id and re-throws on failure,
        // so a normal return is SUCCESS; a thrown exception propagates to the poller as a failed run.
        fns.put("iqc-initial-eval", (b, p, t, by) -> {
            iqcInitialEval.ingest(b, p, t, by);
            return EtlRunStatus.SUCCESS;
        });
    }

    /** @return the ingest function for {@code sourceKey}, or {@code null} if none is registered. */
    public IngestFn get(String sourceKey) {
        return fns.get(sourceKey);
    }

    /** IPQC's service takes a File; write the bytes to a temp .xlsx, ingest, then delete. */
    private EtlRunStatus ingestViaTempFile(IpqcPlanIngestionService service, byte[] bytes) {
        Path tmp = null;
        try {
            tmp = Files.createTempFile("ipqc-plan-", ".xlsx");
            Files.write(tmp, bytes);
            return service.ingest(tmp.toFile()).status();
        } catch (Exception e) {
            throw new IllegalStateException("IPQC temp-file ingest failed", e);
        } finally {
            if (tmp != null) {
                try { Files.deleteIfExists(tmp); } catch (Exception ignore) { /* best effort */ }
            }
        }
    }
}
