package com.smtv.dashboard.master.seed;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Seeds the {@link MasterSeedProperties} roster on startup. Runs in {@code @PostConstruct} — during
 * bean initialisation, which completes BEFORE Quartz's {@code SchedulerFactoryBean} starts in the
 * SmartLifecycle phase — so the roster is present before the first ETL poll fires. The upsert-by-code
 * in {@link MasterSeedService} makes it idempotent across restarts.
 */
@Component
public class MasterSeedRunner {

    private static final Logger log = LoggerFactory.getLogger(MasterSeedRunner.class);

    private final MasterSeedProperties props;
    private final MasterSeedService service;

    public MasterSeedRunner(MasterSeedProperties props, MasterSeedService service) {
        this.props = props;
        this.service = service;
    }

    @PostConstruct
    public void seed() {
        if (!props.enabled()) {
            log.info("master-seed: disabled (smtv.master-seed.enabled=false) — skipping");
            return;
        }
        MasterSeedService.SeedResult sup = service.seedSuppliers(props.suppliers());
        MasterSeedService.SeedResult cus = service.seedCustomers(props.customers());
        log.info("master-seed: suppliers {} new / {} updated, customers {} new / {} updated",
            sup.inserted(), sup.updated(), cus.inserted(), cus.updated());
    }
}
