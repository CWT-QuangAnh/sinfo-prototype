package com.smtv.dashboard.dkmt.mqtt;

import com.smtv.dashboard.dkmt.entity.DkmtArea;
import com.smtv.dashboard.dkmt.entity.DkmtCondensation;
import com.smtv.dashboard.dkmt.repository.DkmtAreaRepository;
import com.smtv.dashboard.dkmt.repository.DkmtCondensationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/** Ghi một tin telemetry ĐKMT xuống DB: số đo vào {@code dkmt_area} khớp theo {@code mqtt_key}
 *  (KHÔNG phải {@code sensor_code} — đó là danh tính thiết bị Kiza HTTP do DkmtDeviceProvisioner
 *  sở hữu), phán định "Ngưng tụ" vào {@code dkmt_condensation}.
 *
 *  <p>Cả tin nằm trong MỘT transaction: hoặc cả tin vào, hoặc không gì cả — wall không được trộn
 *  số mới của vài khu vực với số cũ của khu vực còn lại. */
@Component
public class DkmtTelemetryWriter {

    private static final Logger log = LoggerFactory.getLogger(DkmtTelemetryWriter.class);

    private final DkmtAreaRepository areas;
    private final DkmtCondensationRepository condensation;

    public DkmtTelemetryWriter(DkmtAreaRepository areas, DkmtCondensationRepository condensation) {
        this.areas = areas;
        this.condensation = condensation;
    }

    // timeout=5: chạy trên writeExecutor riêng (xem MqttSniffer) chứ không còn trên luồng session
    // Netty, nhưng luồng đó vẫn duy nhất và dùng chung cho mọi tin — một query kẹt lâu vẫn phải bị
    // cắt để không giữ chỗ vô hạn và làm hàng đợi capacity-1 phía sau dồn ứ, rớt tin liên tục.
    @Transactional(timeout = 5)
    public void write(DkmtTelemetry telemetry) {
        writeReadings(telemetry.sensors());
        writeCondensation(telemetry.condensation());
    }

    private void writeReadings(Map<String, DkmtTelemetry.Reading> sensors) {
        List<String> unknown = new java.util.ArrayList<>();
        for (var entry : sensors.entrySet()) {
            var area = areas.findByMqttKey(entry.getKey());
            if (area.isEmpty()) {
                unknown.add(entry.getKey());
                continue;
            }
            apply(area.get(), entry.getValue());
        }
        if (!unknown.isEmpty()) {
            // KHÔNG tự tạo khu vực: area thiếu tên/nhà máy/tầng/ngưỡng sẽ hiện lên wall dạng thô.
            // Cách sửa đúng là thêm/sửa dkmt_area (hoặc cấu hình mqtt-key của thiết bị) cho khớp
            // khoá KIZA gửi.
            log.warn("Bỏ qua {} khoá sensor không khớp dkmt_area.mqtt_key nào: {}",
                unknown.size(), unknown);
        }
    }

    /** Trường null = KIZA không gửi giá trị đó trong tin này → giữ giá trị cũ. Ghi đè bằng null sẽ
     *  xoá trắng ô đo trên wall chỉ vì một tin thiếu trường. */
    private void apply(DkmtArea area, DkmtTelemetry.Reading reading) {
        if (reading.temperature() != null) {
            area.setTemperature(reading.temperature());
        }
        if (reading.humidity() != null) {
            area.setHumidity(reading.humidity());
        }
        areas.save(area);
    }

    /** Chỉ hai giá trị này được coi là phán định hợp lệ (quyết định của khách hàng). So khớp phân
     *  biệt hoa/thường — đúng như KIZA đã biết là gửi; một biến thể hoa/thường khác chính là loại
     *  giá trị lạ mà WARN bên dưới cần lộ ra, không được âm thầm chấp nhận. */
    private static final String VERDICT_OK = "OK";
    private static final String VERDICT_NG = "NG";

    /** Verdict null = payload không có khối "Factory" → giữ phán định đang lưu. Verdict không phải
     *  OK/NG (kể cả sau trim) → CŨNG giữ phán định đang lưu, KHÔNG ghi đè bằng giá trị lạ: một
     *  chuỗi bất thường từ KIZA không được tự suy diễn thành OK (an toàn giả) hay NG (báo động giả),
     *  và cũng không được âm thầm nuốt mất — log.warn ở đây là nơi duy nhất giá trị lạ này lộ ra để
     *  người vận hành đi kiểm tra định dạng KIZA đang gửi thực tế.
     *
     *  <p>⚠️ Lưu ý an toàn: ta mới chỉ QUAN SÁT KIZA gửi "OK"; dạng biểu diễn của nó cho một sự kiện
     *  ngưng tụ THẬT (NG) chưa được xác nhận. Theo quy tắc này, nếu tín hiệu NG của KIZA không đúng
     *  hệt chuỗi "NG", nó sẽ bị coi là giá trị lạ → giữ phán định cũ + log (KHÔNG hiện NG trên wall).
     *  WARN chính là thứ giữ cho sự cố đó không bị chìm trong im lặng. */
    private void writeCondensation(String verdict) {
        if (verdict == null) {
            return;
        }
        String trimmed = verdict.trim();
        if (!VERDICT_OK.equals(trimmed) && !VERDICT_NG.equals(trimmed)) {
            log.warn("Giá trị phán định Ngưng tụ lạ từ KIZA (không phải OK/NG), giữ nguyên phán "
                + "định đang lưu: '{}'", verdict);
            return;
        }
        var existing = condensation.findById(DkmtTelemetryParser.FACTORY_KEY);
        if (existing.isPresent()) {
            // Stamp updated_at TƯỜNG MINH ở đây, không dựa vào dirty-checking của Hibernate: KIZA
            // gửi "OK" liên tục ở trạng thái ổn định, setVerdict() với đúng giá trị cũ sẽ KHÔNG làm
            // entity bẩn, @PreUpdate không chạy, và updated_at đứng im ở tin OK đầu tiên — người vận
            // hành nhìn cột này lúc sự cố sẽ tưởng luồng dữ liệu đã chết dù nó vẫn sống. Set trực
            // tiếp buộc entity bẩn (giá trị mới luôn khác giá trị đang mang) nên UPDATE luôn được
            // phát, dù verdict có đổi hay không.
            existing.get().setVerdict(trimmed);
            existing.get().setUpdatedAt(Instant.now());
            condensation.save(existing.get());
        } else {
            condensation.save(new DkmtCondensation(DkmtTelemetryParser.FACTORY_KEY, trimmed));
        }
    }
}
