package com.smtv.dashboard.dkmt.mqtt;

import io.moquette.broker.security.IAuthenticator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** Xác thực client MQTT bằng đúng MỘT cặp username/password lấy từ config (cặp cấp cho KIZA).
 *  Fail-closed: nếu credential chưa được cấu hình thì từ chối tất cả — quên set env không được
 *  biến thành broker mở toang. */
@Component
@ConditionalOnProperty(prefix = "smtv.dkmt.mqtt", name = "enabled", havingValue = "true")
public class MqttAuthenticator implements IAuthenticator {

    private static final Logger log = LoggerFactory.getLogger(MqttAuthenticator.class);

    private final MqttProperties props;

    public MqttAuthenticator(MqttProperties props) {
        this.props = props;
    }

    @Override
    public boolean checkValid(String clientId, String username, byte[] password) {
        if (isBlank(props.username()) || isBlank(props.password())) {
            log.warn("MQTT credential chưa cấu hình (DKMT_MQTT_USERNAME/PASSWORD) — từ chối client {}", clientId);
            return false;
        }
        if (username == null || password == null) {
            log.warn("MQTT từ chối kết nối anonymous từ client {}", clientId);
            return false;
        }
        boolean ok = props.username().equals(username)
            && MessageDigest.isEqual(props.password().getBytes(StandardCharsets.UTF_8), password);
        if (!ok) {
            log.warn("MQTT sai credential từ client {} (username='{}')", clientId, username);
        }
        return ok;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
