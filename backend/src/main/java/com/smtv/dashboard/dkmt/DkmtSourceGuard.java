package com.smtv.dashboard.dkmt;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Chặn khởi động backend nếu CẢ HAI nguồn dữ liệu ĐKMT — Kiza HTTP poller (di sản,
 * {@code smtv.dkmt.kiza.enabled}) và MQTT ingest (nguồn được hỗ trợ,
 * {@code smtv.dkmt.mqtt.enabled}) — cùng được bật.
 *
 * <p>{@code KizaPollingScheduler} và MQTT writer cùng ghi các cột {@code temperature}/
 * {@code humidity} trên {@code dkmt_area}. Entity này mang {@code @Version}, nên một lượt poll
 * và một message MQTT ghi đồng thời sẽ ném {@code OptimisticLockingFailureException} — rollback
 * TOÀN BỘ message MQTT (cả 8 khu vực lẫn phán định Ngưng tụ), mất dữ liệu tốt. Giữa các lần va
 * chạm, số đo "nhảy" qua lại giữa hai nguồn — trông như cảm biến chập chờn chứ không lộ ra là
 * lỗi cấu hình.
 *
 * <p>HTTP polling đã được xác nhận nghỉ hưu, không còn dùng trong vận hành thực tế — guard này
 * chỉ là bảo hiểm rẻ tiền để việc bật lại polling sau này không âm thầm phá dữ liệu MQTT. Trong
 * vận hành bình thường nó không bao giờ được kích hoạt. Thà chặn khởi động còn hơn âm thầm chọn
 * một nguồn thắng — một hệ thống tự chọn thắng thua sẽ có hành vi không ai đoán được từ cấu hình.
 */
@Component
public class DkmtSourceGuard {

    public DkmtSourceGuard(
        @Value("${smtv.dkmt.mqtt.enabled}") boolean mqttEnabled,
        @Value("${smtv.dkmt.kiza.enabled}") boolean kizaEnabled) {
        if (mqttEnabled && kizaEnabled) {
            throw new IllegalStateException(
                "smtv.dkmt.mqtt.enabled và smtv.dkmt.kiza.enabled đang cùng bật true: cả hai ghi "
                    + "chung cột temperature/humidity trên dkmt_area và sẽ phá dữ liệu của nhau. "
                    + "Hãy tắt Kiza polling (KIZA_POLLING_ENABLED=false hoặc "
                    + "smtv.dkmt.kiza.enabled=false) — MQTT là nguồn được hỗ trợ, HTTP polling đã "
                    + "nghỉ hưu.");
        }
    }
}
