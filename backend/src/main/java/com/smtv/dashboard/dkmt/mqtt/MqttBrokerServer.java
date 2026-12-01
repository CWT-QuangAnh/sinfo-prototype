package com.smtv.dashboard.dkmt.mqtt;

import io.moquette.broker.Server;
import io.moquette.broker.config.IConfig;
import io.moquette.broker.config.MemoryConfig;
import io.moquette.broker.security.PermitAllAuthorizatorPolicy;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Properties;

/** MQTT broker nhúng (Moquette) chạy trong tiến trình backend — KIZA kết nối vào đây để push
 *  telemetry ĐKMT. Chỉ được tạo khi {@code smtv.dkmt.mqtt.enabled=true}: bật broker là mở một
 *  cổng mạng, nên dev/CI mặc định không dựng.
 *
 *  <p>Broker chạy in-memory, không TLS (chỉ dùng trong mạng nội bộ), chặn anonymous — xác thực
 *  qua {@link MqttAuthenticator}, và mọi PUBLISH đi qua {@link MqttSniffer}.
 *
 *  <p><b>Fail-soft:</b> broker dựng không được (hay gặp nhất: cổng đã bị chiếm) chỉ log ERROR chứ
 *  không ném — ĐKMT là một block, không được phép kéo sập cả QC dashboard. */
@Component
@ConditionalOnProperty(prefix = "smtv.dkmt.mqtt", name = "enabled", havingValue = "true")
public class MqttBrokerServer {

    private static final Logger log = LoggerFactory.getLogger(MqttBrokerServer.class);

    private final MqttProperties props;
    private final MqttAuthenticator authenticator;
    private final MqttSniffer sniffer;
    private final Server broker = new Server();
    private boolean started;

    public MqttBrokerServer(MqttProperties props, MqttAuthenticator authenticator, MqttSniffer sniffer) {
        this.props = props;
        this.authenticator = authenticator;
        this.sniffer = sniffer;
    }

    @PostConstruct
    public void start() {
        if (props.username() == null || props.username().isBlank()
            || props.password() == null || props.password().isBlank()) {
            log.warn("MQTT broker bật nhưng CHƯA cấu hình DKMT_MQTT_USERNAME/PASSWORD — "
                + "sẽ từ chối MỌI client");
        }
        try {
            broker.startServer(buildConfig(), List.of(sniffer), null, authenticator,
                new PermitAllAuthorizatorPolicy());
            started = true;
            log.info("MQTT broker ĐKMT đang lắng nghe {}:{} (anonymous: tắt, TLS: tắt — chỉ dùng LAN)",
                props.host(), props.port());
        } catch (Exception e) {
            // KHÔNG ném tiếp: @PostConstruct ném ra là Spring fail context => sập CẢ backend.
            // ĐKMT chỉ là một block; mất nó không đáng để kéo theo IQC/OQC/IPQC/claim/mold.
            log.error("MQTT broker ĐKMT KHÔNG khởi động được trên {}:{} — backend vẫn chạy bình thường "
                    + "nhưng KIZA sẽ KHÔNG push được dữ liệu vào. Thường do cổng {} đã bị tiến trình "
                    + "khác chiếm; sửa xong phải khởi động lại backend.",
                props.host(), props.port(), props.port(), e);
            releaseAfterFailedStart();
        }
    }

    /** startServer() có thể đã kịp dựng scheduler/session/Netty threads trước khi bind lỗi — cố thu
     *  hồi để không rò thread. stopServer() của Moquette 0.17 không null-guard hết nên chính nó có
     *  thể ném; nuốt ở đây vì đây là dọn dẹp best-effort trên đường lỗi, và lỗi gốc đã được log. */
    private void releaseAfterFailedStart() {
        try {
            broker.stopServer();
        } catch (Exception cleanupFailure) {
            log.debug("Bỏ qua lỗi khi dọn dẹp broker sau khi start() thất bại", cleanupFailure);
        }
    }

    @PreDestroy
    public void stop() {
        // start() chưa chạy xong (vd. lỗi bind cổng) thì Moquette 0.17 stopServer() sẽ NPE trên
        // các trường nội bộ (scheduler/sessions/interceptor) chưa được khởi tạo — bỏ qua để
        // không che mất lỗi start() gốc.
        if (!started) {
            return;
        }
        broker.stopServer();
        log.info("MQTT broker ĐKMT đã dừng");
    }

    /** Package-private để test khẳng định các cờ an toàn. */
    IConfig buildConfig() {
        Properties p = new Properties();
        p.setProperty(IConfig.HOST_PROPERTY_NAME, props.host());
        p.setProperty(IConfig.PORT_PROPERTY_NAME, String.valueOf(props.port()));
        p.setProperty(IConfig.ALLOW_ANONYMOUS_PROPERTY_NAME, "false");
        p.setProperty(IConfig.PERSISTENCE_ENABLED_PROPERTY_NAME, "false");
        p.setProperty(IConfig.WEB_SOCKET_PORT_PROPERTY_NAME, "disabled");
        // Broker chỉ dùng trong LAN nội bộ — không được gọi ra ngoài để "phone home" telemetry.
        p.setProperty(IConfig.ENABLE_TELEMETRY_NAME, "false");
        return new MemoryConfig(p);
    }
}
