package com.smtv.dashboard.dkmt.mqtt;

import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.StreamReadConstraints;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/** Parse payload JSON KIZA publish lên topic ĐKMT thành {@link DkmtTelemetry}.
 *
 *  <p>Định dạng: object cấp 1 mà MỖI khoá là một sensor ("sensor 1", "sensor 3-1", …) trỏ tới
 *  {@code {"t":…,"h":…,"status":…,"dp":…,"condensation":…,"color":…}}, cộng một khoá đặc biệt
 *  {@value #FACTORY_KEY} chứa phán định {@value #CONDENSATION_FIELD}.
 *
 *  <p>Chỉ đọc {@code t}/{@code h} và phán định — các trường còn lại chưa hiển thị ở đâu nên bỏ qua
 *  thay vì lưu dữ liệu không ai đọc. Trường lạ cũng bỏ qua để KIZA thêm field không làm chết ingest. */
@Component
public class DkmtTelemetryParser {

    /** Khoá cấp nhà máy — KHÔNG phải sensor. */
    public static final String FACTORY_KEY = "Factory";
    /** Tên trường phán định bên trong khối {@value #FACTORY_KEY}. */
    public static final String CONDENSATION_FIELD = "Ngưng tụ";

    /** Payload thật chỉ lồng sâu 2 cấp (object sensor nằm trong object gốc). 20 là biên rộng —
     *  dư sức cho payload thật lẫn vài cấp KIZA thêm về sau, nhưng vẫn chặn được payload cố tình
     *  lồng sâu hàng trăm/nghìn cấp để tràn ngăn xếp (StackOverflowError — một Error, không phải
     *  Exception, nên catch(Exception) ở dưới KHÔNG bắt được nếu để lọt qua Jackson mặc định). */
    private static final int MAX_NESTING_DEPTH = 20;

    private final ObjectMapper mapper = buildMapper();

    private static ObjectMapper buildMapper() {
        JsonFactory factory = JsonFactory.builder()
            .streamReadConstraints(StreamReadConstraints.builder()
                .maxNestingDepth(MAX_NESTING_DEPTH)
                .build())
            .build();
        return new ObjectMapper(factory);
    }

    /** @throws IllegalArgumentException nếu payload không phải JSON object — ném để writer KHÔNG
     *  ghi một phần; ghi nửa vời sẽ trộn số mới của vài khu vực với số cũ của khu vực còn lại. */
    public DkmtTelemetry parse(byte[] payload) {
        JsonNode root;
        try {
            root = mapper.readTree(payload);
        } catch (Exception e) {
            throw new IllegalArgumentException("Payload ĐKMT không phải JSON hợp lệ", e);
        }
        if (root == null || !root.isObject()) {
            throw new IllegalArgumentException("Payload ĐKMT phải là JSON object ở cấp ngoài cùng");
        }

        Map<String, DkmtTelemetry.Reading> sensors = new LinkedHashMap<>();
        String condensation = null;
        var fields = root.fields();
        while (fields.hasNext()) {
            var entry = fields.next();
            if (FACTORY_KEY.equals(entry.getKey())) {
                condensation = readCondensation(entry.getValue());
            } else if (entry.getValue().isObject()) {
                sensors.put(entry.getKey(), new DkmtTelemetry.Reading(
                    number(entry.getValue(), "t"), number(entry.getValue(), "h")));
            }
        }
        return new DkmtTelemetry(Map.copyOf(sensors), condensation);
    }

    /** So khớp khoá theo mặt chữ, KHÔNG theo byte: một chặng trung gian (hoặc chính KIZA) có thể
     *  gửi "Ngưng tụ" ở dạng Unicode NFD (chữ cái + dấu tổ hợp rời) thay vì NFC — cùng hiển thị,
     *  khác byte. {@code factory.path(CONDENSATION_FIELD)} so bằng {@code String.equals} nguyên
     *  bản nên bỏ lỡ NFD, phán định rớt lặng lẽ (lỗi C4, xác minh sống bắt được). Chuẩn hoá cả khoá
     *  đọc được lẫn khoá đích về NFC trước khi so khớp thì khớp bất kể chuẩn hoá gốc. */
    private static String readCondensation(JsonNode factory) {
        String target = java.text.Normalizer.normalize(CONDENSATION_FIELD, java.text.Normalizer.Form.NFC);
        var fields = factory.fields();
        while (fields.hasNext()) {
            var e = fields.next();
            if (java.text.Normalizer.normalize(e.getKey(), java.text.Normalizer.Form.NFC).equals(target)) {
                return e.getValue().isTextual() ? e.getValue().asText() : null;
            }
        }
        return null;
    }

    private static Double number(JsonNode sensor, String field) {
        JsonNode v = sensor.path(field);
        return v.isNumber() ? v.asDouble() : null;
    }
}
