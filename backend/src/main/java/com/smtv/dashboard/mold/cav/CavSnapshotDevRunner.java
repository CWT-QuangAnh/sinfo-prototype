package com.smtv.dashboard.mold.cav;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/** Dev only: build the CAV-missing snapshot once at boot, AFTER mold (@Order 10) and IQC (@Order 20)
 *  fixtures have loaded, so `defined` exists before the comparison (R6). */
@Component
@Profile("dev")
@Order(30)
public class CavSnapshotDevRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(CavSnapshotDevRunner.class);
    private final CavMissingSnapshotService service;

    public CavSnapshotDevRunner(CavMissingSnapshotService service) { this.service = service; }

    @Override
    public void run(ApplicationArguments args) {
        service.refresh();
        log.info("CAV-missing snapshot built (dev boot)");
    }
}
