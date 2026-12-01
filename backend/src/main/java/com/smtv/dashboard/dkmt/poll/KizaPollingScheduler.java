package com.smtv.dashboard.dkmt.poll;

import com.smtv.dashboard.dkmt.entity.DkmtArea;
import com.smtv.dashboard.dkmt.kiza.KizaClient;
import com.smtv.dashboard.dkmt.kiza.KizaProperties;
import com.smtv.dashboard.dkmt.kiza.KizaReading;
import com.smtv.dashboard.dkmt.repository.DkmtAreaRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.Optional;

/** Polls Kiza on a fixed interval and writes each configured device's latest t/h onto its
 *  {@code dkmt_area} row. A null field (no fresh datapoint) leaves the previous value intact; a
 *  per-device failure logs a warning and the cycle continues. Active only when
 *  {@code smtv.dkmt.kiza.enabled=true}. */
@Component
@ConditionalOnProperty(prefix = "smtv.dkmt.kiza", name = "enabled", havingValue = "true")
public class KizaPollingScheduler {

    private static final Logger log = LoggerFactory.getLogger(KizaPollingScheduler.class);

    private final KizaProperties props;
    private final KizaClient client;
    private final DkmtAreaRepository repo;

    public KizaPollingScheduler(KizaProperties props, KizaClient client, DkmtAreaRepository repo) {
        this.props = props;
        this.client = client;
        this.repo = repo;
    }

    @Scheduled(fixedDelayString = "#{${smtv.dkmt.kiza.poll-interval-seconds} * 1000}")
    public void poll() {
        for (KizaProperties.Device d : props.devices()) {
            if (d.deviceId() == null || d.deviceId().isBlank()) {
                continue;   // unset KIZA_DEV_n — nothing to poll for this area
            }
            try {
                updateOne(d.deviceId());
            } catch (Exception e) {
                log.warn("Kiza poll failed for device {}: {}", d.deviceId(), e.toString());
            }
        }
    }

    // Each repo.save runs in its own default Spring Data transaction — independently atomic,
    // so one failing device never rolls back another's save.
    private void updateOne(String deviceId) {
        KizaReading reading = client.latest(deviceId);
        Optional<DkmtArea> found = repo.findBySensorCode(deviceId);
        if (found.isEmpty()) {
            log.warn("Kiza device {} has no dkmt_area row (provisioning skipped?)", deviceId);
            return;
        }
        DkmtArea area = found.get();
        if (reading.temperature() != null) area.setTemperature(reading.temperature());
        if (reading.humidity() != null) area.setHumidity(reading.humidity());
        repo.save(area);
    }
}
