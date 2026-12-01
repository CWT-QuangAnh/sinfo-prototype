package com.smtv.dashboard.dkmt.mqtt;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Cấu hình MQTT broker nhúng dưới {@code smtv.dkmt.mqtt.*}. KIZA kết nối vào broker này và push
 *  telemetry ĐKMT. {@code enabled} là công tắc tổng (mặc định tắt — bật broker là mở một cổng
 *  mạng, không được bật ngầm ở dev/CI). {@code username}/{@code password} là cặp credential duy
 *  nhất cấp cho KIZA, env-supplied ở prod. {@code topic} là topic DUY NHẤT {@link MqttSniffer}
 *  chấp nhận NGHI xuống DB (ingest) — mọi topic khác vẫn được LOG nguyên văn (chẩn đoán) nhưng
 *  không được phép ghi đè {@code dkmt_area}/{@code dkmt_condensation}: một topic status của KIZA,
 *  một retained message, hay một Last-Will payload tình cờ đúng hình dạng JSON mong đợi không được
 *  phép đè lên phán định Ngưng tụ — một tín hiệu an toàn. */
@ConfigurationProperties(prefix = "smtv.dkmt.mqtt")
public record MqttProperties(
    boolean enabled,
    String host,
    int port,
    String username,
    String password,
    String topic
) {
    public MqttProperties {
        if (host == null || host.isBlank()) host = "0.0.0.0";   // nghe mọi interface: KIZA ở máy khác trong LAN
        if (port <= 0) port = 1883;
        if (topic == null || topic.isBlank()) topic = "smtv/dkmt";
    }
}
