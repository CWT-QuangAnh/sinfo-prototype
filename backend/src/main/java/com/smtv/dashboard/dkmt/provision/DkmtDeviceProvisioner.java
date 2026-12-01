package com.smtv.dashboard.dkmt.provision;

import com.smtv.dashboard.dkmt.entity.DkmtArea;
import com.smtv.dashboard.dkmt.kiza.KizaProperties;
import com.smtv.dashboard.dkmt.repository.DkmtAreaRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** Syncs {@code dkmt_area} master rows to the configured Kiza device list at startup. The config
 *  list is the single source of truth: new deviceIds are inserted, changed labels updated, and rows
 *  whose deviceId left the list are deleted. Existing temperature/humidity readings are preserved
 *  across an update. No-op when no devices are configured (dev keeps its demo seed). */
@Component
public class DkmtDeviceProvisioner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DkmtDeviceProvisioner.class);

    private final KizaProperties props;
    private final DkmtAreaRepository repo;

    public DkmtDeviceProvisioner(KizaProperties props, DkmtAreaRepository repo) {
        this.props = props;
        this.repo = repo;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        sync();
    }

    public void sync() {
        List<KizaProperties.Device> devices = props.devices();
        if (devices.isEmpty()) {
            return;   // nothing configured — leave existing (e.g. dev demo seed) untouched
        }
        // Incomplete config (an unset KIZA_DEV_n env var leaves a blank device-id): skip the whole
        // ĐKMT sync rather than provision garbage or delete real rows. Polling is gated separately
        // (smtv.dkmt.kiza.enabled) and the poller also skips blank ids, so the tile simply shows
        // whatever already exists until every device-id is supplied.
        boolean incomplete = devices.stream()
            .anyMatch(d -> d.deviceId() == null || d.deviceId().isBlank());
        if (incomplete) {
            log.warn("Cấu hình thiết bị Kiza CHƯA đủ (có device-id rỗng — thiếu một biến môi trường "
                + "KIZA_DEV_*) — bỏ qua toàn bộ đồng bộ ĐKMT, dkmt_area giữ nguyên hiện trạng. LƯU Ý: "
                + "các biến KIZA_DEV_1..8 vẫn BẮT BUỘC dù chỉ vận hành qua MQTT — đây là nguồn DUY "
                + "NHẤT tạo dòng dkmt_area; xoá chúng trên một DB rỗng nghĩa là dkmt_area trống, tile "
                + "ĐKMT trên wall trống, và MQTT sẽ chỉ log \"Bỏ qua N khoá sensor không khớp\" mãi "
                + "mãi vì không còn area nào để khớp.");
            return;
        }
        // Null hoá mqtt_key trên MỌI dòng trước khi gán lại, để thứ tự gán trong vòng lặp dưới đây
        // không còn ý nghĩa: một cặp thiết bị hoán đổi mqtt-key cho nhau (hoặc một dòng copy-paste
        // quên đổi mqtt-key) trước đây có thể khiến dòng đầu giữ khoá dòng thứ hai vẫn đang giữ,
        // flush ném unique violation trên uk_dkmt_area_mqtt_key, và vì run() không có try/catch,
        // ApplicationRunner ném ra làm SpringApplication.run thất bại — sập CẢ backend, không chỉ
        // Block 08. Chạy trong CÙNG transaction với run() (self-invocation không tạo boundary mới),
        // nên một lỗi giữa chừng của vòng lặp dưới đây rollback luôn cả bước null hoá này.
        repo.clearAllMqttKeys();
        for (KizaProperties.Device d : devices) {
            DkmtArea area = repo.findBySensorCode(d.deviceId()).orElseGet(DkmtArea::new);
            area.setSensorCode(d.deviceId());
            area.setMqttKey(d.mqttKey());
            area.setName(d.name());
            area.setCode(d.code());
            area.setFactory(d.factory());
            area.setFloor(d.floor());
            area.setDisplayOrder(d.order());
            repo.save(area);
        }
        Set<String> configured = devices.stream()
            .map(KizaProperties.Device::deviceId).collect(Collectors.toSet());
        List<DkmtArea> orphans = repo.findAll().stream()
            .filter(a -> !configured.contains(a.getSensorCode())).toList();
        if (!orphans.isEmpty()) {
            log.info("Removing {} dkmt_area row(s) no longer in Kiza device config", orphans.size());
            repo.deleteAll(orphans);
        }
    }
}
