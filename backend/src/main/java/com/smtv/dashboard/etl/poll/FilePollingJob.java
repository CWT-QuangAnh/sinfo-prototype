package com.smtv.dashboard.etl.poll;

import com.smtv.dashboard.etl.schedule.EtlProperties;
import com.smtv.dashboard.mold.cav.CavMissingSnapshotService;
import com.smtv.dashboard.settings.alert.NgAlertService;
import org.quartz.DisallowConcurrentExecution;
import org.quartz.JobExecutionContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.quartz.QuartzJobBean;

/** Quartz job: poll one source GROUP once per cycle (sharing the listing of each root). Four triggers
 *  drive this same job (see {@link com.smtv.dashboard.etl.schedule.QuartzConfig}): the {@code MEASUREMENT}
 *  (LOCAL IQC), {@code IPQC} (LOCAL IPQC) and {@code ONEDRIVE} (OQC) groups on the fast cadence, and the
 *  {@code REFERENCE} group (Mold + Claim/BTCL) on the slow cadence. Splitting IPQC and OneDrive OQC onto
 *  their own triggers keeps a slow root listing in one from head-of-line-blocking the others. The group
 *  is passed via the trigger's job-data key {@value #GROUP_KEY}. NG alerts come from measurement ingests,
 *  so only the measurement cycle dispatches the consolidated email (an idempotent DB scan that still
 *  picks up IPQC/OQC NG lots ingested by the other cycles).
 *  {@code @DisallowConcurrentExecution} prevents a slow cycle from overlapping the next trigger of the
 *  SAME job — so the duration is timed and a WARN logged when it exceeds that group's interval. */
@DisallowConcurrentExecution
public class FilePollingJob extends QuartzJobBean {

    private static final Logger log = LoggerFactory.getLogger(FilePollingJob.class);

    /** Job-data key carrying the source group name. {@link #GROUP_REFERENCE} ⇒ slow; {@link #GROUP_ONEDRIVE}
     *  ⇒ the OneDrive OQC sources on their own fast trigger; anything else ⇒ LOCAL measurement (fast). */
    public static final String GROUP_KEY = "group";
    public static final String GROUP_MEASUREMENT = "measurement";
    public static final String GROUP_REFERENCE = "reference";
    /** OneDrive OQC sources — same fast cadence as measurement but on a SEPARATE trigger/thread so their
     *  slow first-run delta crawl can't block the LOCAL IQC polls. */
    public static final String GROUP_ONEDRIVE = "onedrive";
    /** LOCAL IPQC sources — same fast cadence as measurement but on a SEPARATE trigger/thread so a slow
     *  IQC root listing can't head-of-line-block the IPQC polls (and vice versa). */
    public static final String GROUP_IPQC = "ipqc";

    private final PolledSourceRegistry registry;
    private final FilePollingService pollingService;
    private final NgAlertService ngAlertService;
    private final EtlProperties props;
    private final CavMissingSnapshotService cavSnapshotService;

    public FilePollingJob(PolledSourceRegistry registry, FilePollingService pollingService,
                          NgAlertService ngAlertService, EtlProperties props,
                          CavMissingSnapshotService cavSnapshotService) {
        this.registry = registry;
        this.pollingService = pollingService;
        this.ngAlertService = ngAlertService;
        this.props = props;
        this.cavSnapshotService = cavSnapshotService;
    }

    @Override
    protected void executeInternal(JobExecutionContext context) {
        String requested = context.getMergedJobDataMap().getString(GROUP_KEY);

        String group;
        java.util.List<PolledFileSource> sources;
        int interval;
        if (GROUP_REFERENCE.equals(requested)) {
            group = GROUP_REFERENCE;
            sources = registry.referenceSources();
            interval = props.slowPollIntervalSeconds();
        } else if (GROUP_ONEDRIVE.equals(requested)) {
            group = GROUP_ONEDRIVE;
            sources = registry.onedriveSources();
            interval = props.pollIntervalSeconds();
        } else if (GROUP_IPQC.equals(requested)) {
            group = GROUP_IPQC;
            sources = registry.ipqcSources();
            interval = props.pollIntervalSeconds();
        } else {
            group = GROUP_MEASUREMENT;
            sources = registry.measurementSources();
            interval = props.pollIntervalSeconds();
        }

        long startNanos = System.nanoTime();
        pollingService.pollAll(sources);
        // NG alerts originate from measurement/OQC ingests, but scanAndDispatch() is a consolidated,
        // idempotent DB scan — running it once on the measurement cycle still picks up OQC NG lots
        // (ingested by the separate ONEDRIVE cycle) within one fast interval, without a second sender.
        if (GROUP_MEASUREMENT.equals(group)) ngAlertService.scanAndDispatch();

        long durationMillis = (System.nanoTime() - startNanos) / 1_000_000L;
        if (overran(durationMillis, interval)) {
            log.warn("ETL poll cycle [{}] took {} ms, exceeding the {}s interval — cycles will run "
                + "back-to-back; raise the interval or reduce per-cycle work", group, durationMillis, interval);
        } else {
            log.info("ETL poll cycle [{}] completed in {} ms (interval {}s)", group, durationMillis, interval);
        }

        // Materialize the CAV-missing snapshot from freshly-ingested data (mold-gated internally).
        cavSnapshotService.refresh();
    }

    /** True when a cycle's wall-clock exceeded its scheduling interval, meaning the next trigger
     *  cannot start on time and polling degrades into continuous back-to-back cycles. */
    static boolean overran(long durationMillis, int intervalSeconds) {
        return durationMillis > intervalSeconds * 1000L;
    }
}
