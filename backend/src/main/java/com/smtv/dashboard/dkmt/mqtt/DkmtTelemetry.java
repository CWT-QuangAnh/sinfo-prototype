package com.smtv.dashboard.dkmt.mqtt;

import java.util.Map;

/** Một tin telemetry ĐKMT đã parse. {@code sensors} khoá theo đúng chuỗi KIZA gửi
 *  ("sensor 1", "sensor 3-1", …) — trùng với {@code dkmt_area.sensor_code}.
 *  {@code condensation} là phán định "Ngưng tụ" cấp nhà máy, giữ NGUYÊN VĂN chuỗi KIZA gửi;
 *  null nghĩa là payload không có khối "Factory" (chưa biết), không phải "an toàn". */
public record DkmtTelemetry(Map<String, Reading> sensors, String condensation) {

    /** Nhiệt độ (°C) và độ ẩm (%) của một khu vực. Null = KIZA không gửi trường đó trong tin này. */
    public record Reading(Double temperature, Double humidity) {}
}
