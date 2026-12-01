package com.smtv.dashboard.etl.schedule;

import com.smtv.dashboard.etl.audit.EtlDeltaCursorRepository;
import com.smtv.dashboard.etl.audit.EtlDriveFolderRepository;
import org.quartz.JobExecutionContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.quartz.QuartzJobBean;

/** Nightly safety net: clear every delta cursor AND the folder index so the next poll re-enumerates
 *  in full — this re-reports files that previously failed to parse and prunes folders deleted since
 *  the last enumeration (the incremental path only upserts folders, never deletes them). */
public class DeltaResyncJob extends QuartzJobBean {

    private static final Logger log = LoggerFactory.getLogger(DeltaResyncJob.class);

    @Autowired EtlDeltaCursorRepository cursors;
    @Autowired EtlDriveFolderRepository folders;

    @Override
    protected void executeInternal(JobExecutionContext context) {
        cursors.deleteAllInBatch();
        folders.deleteAllInBatch();   // next bootstrap rebuilds the index fresh, dropping stale folders
        log.info("Delta cursors + folder index cleared — next poll will full-enumerate OneDrive roots");
    }
}
