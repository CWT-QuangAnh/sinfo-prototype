package com.smtv.dashboard.dkmt.mqtt;

import io.moquette.interception.AbstractInterceptHandler;
import io.moquette.interception.messages.InterceptPublishMessage;
import io.netty.buffer.ByteBuf;
import io.netty.buffer.ByteBufUtil;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Giai đoạn 1: hook thẳng vào broker, ghi NGUYÊN VĂN mọi message KIZA publish (mọi topic) ra
 *  logger riêng {@code MQTT_INGEST} — Logback route logger này sang file logs/mqtt-ingest.log.
 *  Mục đích là quan sát định dạng dữ liệu thật; chưa parse, chưa ghi dkmt_area (đó là Giai đoạn 2). */
@Component
@ConditionalOnProperty(prefix = "smtv.dkmt.mqtt", name = "enabled", havingValue = "true")
public class MqttSniffer extends AbstractInterceptHandler {

    /** Logger tên riêng (không theo class) để Logback route đúng payload ra file, không lẫn log
     *  lifecycle của broker vào đó. Task 5 bind đúng tên này. */
    public static final String LOGGER_NAME = "MQTT_INGEST";

    /** Payload log ra bị chặn ở đây — vài KB là đủ để chẩn đoán định dạng KIZA gửi, không cần
     *  nguyên văn; nếu không chặn, một client có quyền có thể lặp lại tin khổng lồ và làm đầy ổ đĩa
     *  qua rolling file MQTT_INGEST_FILE (M5/I5). */
    private static final int MAX_RENDERED_CHARS = 4096;

    private static final Logger log = LoggerFactory.getLogger(LOGGER_NAME);
    private static final Logger self = LoggerFactory.getLogger(MqttSniffer.class);

    private final DkmtTelemetryParser parser;
    private final DkmtTelemetryWriter writer;
    private final MqttProperties props;

    /** Ghi DB chạy ở ĐÂY, không phải trên luồng session Netty của Moquette gọi onPublish() — xem
     *  ingest()/writeAsync(). Một luồng DUY NHẤT vì mọi tin ghi đè cùng hàng dkmt_area/
     *  dkmt_condensation: nhiều luồng có thể để một tin cũ chạy xong SAU một tin mới hơn và wall
     *  hiện số liệu cũ. Hàng đợi capacity 1: chỉ số đo MỚI NHẤT còn giá trị, xếp hàng dài phía sau
     *  một DB đang chậm/đứng là vô nghĩa — đầy hàng đợi thì dropOldestAndLog() bỏ tin đang chờ (cũ
     *  hơn) và LOG lại, để một DB đứng lâu không bị nuốt im lặng (đúng thứ I1 muốn vá). */
    private final ThreadPoolExecutor writeExecutor = new ThreadPoolExecutor(
        1, 1, 0L, TimeUnit.MILLISECONDS,
        new ArrayBlockingQueue<>(1),
        r -> {
            Thread t = new Thread(r, "dkmt-mqtt-writer");
            t.setDaemon(true);
            return t;
        },
        MqttSniffer::dropOldestAndLog);

    public MqttSniffer(DkmtTelemetryParser parser, DkmtTelemetryWriter writer, MqttProperties props) {
        this.parser = parser;
        this.writer = writer;
        this.props = props;
    }

    @Override
    public String getID() {
        return "dkmt-mqtt-sniffer";
    }

    @Override
    public void onPublish(InterceptPublishMessage msg) {
        // ByteBuf được Moquette giải phóng sau khi handler trả về — phải copy ra byte[] NGAY.
        ByteBuf buf = msg.getPayload();
        byte[] payload = ByteBufUtil.getBytes(buf);

        log.info("topic={} client={} user={} bytes={} payload={}",
            msg.getTopicName(), msg.getClientID(), msg.getUsername(), payload.length, render(payload));

        // Log thô (trên) LUÔN chạy cho MỌI topic — chẩn đoán "KIZA đang publish sai topic" cần
        // nhìn thấy đúng những tin này. Ingest (ghi dkmt_area/dkmt_condensation) thì KHÔNG: một
        // topic status của KIZA, một retained message, hay một Last-Will payload tình cờ đúng hình
        // dạng JSON mong đợi (khối "Factory", hoặc khoá object khớp một mqtt_key) sẽ đè lên phán
        // định Ngưng tụ — một tín hiệu an toàn — hoặc số đo, chỉ vì publish sai chỗ. Không log WARN
        // khi topic không khớp: gateway publish nhiều topic khác là bình thường, dòng log thô ở
        // trên đã đủ để chẩn đoán, thêm một WARN mỗi tin sẽ chỉ là nhiễu.
        if (props.topic().equals(msg.getTopicName())) {
            ingest(payload);
        }
    }

    /** Parse chạy đồng bộ ngay tại đây (rẻ, đã bị chặn độ sâu — xem DkmtTelemetryParser); ghi DB thì
     *  KHÔNG — bị đẩy sang writeExecutor (I2) để một Postgres chậm/đứng không giữ luồng session của
     *  Moquette, kéo theo cả broker "treo" trước mắt KIZA. */
    private void ingest(byte[] payload) {
        try {
            DkmtTelemetry telemetry = parser.parse(payload);
            writeExecutor.execute(() -> writeAsync(telemetry));
        } catch (Throwable e) {
            // Bắt Throwable, không chỉ Exception: payload lồng quá sâu có thể ném StackOverflowError
            // (một Error, catch(Exception) không bắt được) — lọt ra khỏi đây là Moquette giết cả
            // session, KIZA mất kết nối chỉ vì một tin lỗi. Nuốt bất cứ thứ gì ở đây vẫn an toàn hơn.
            // Log ra logger CỦA CLASS (self), không phải MQTT_INGEST: logger đó additivity=false và
            // chỉ có appender file xoay vòng cho payload thô, không ai tail ngoài lúc setup KIZA —
            // một đợt ingest hỏng toàn bộ sẽ vô hình nếu log ở đó (I1).
            self.warn("Không ingest được tin ĐKMT (payload thô đã được ghi ở dòng trên)", e);
        }
    }

    /** Chạy trên writeExecutor, không phải luồng gọi ingest()/onPublish() — lỗi ở đây phải tự bắt
     *  và tự log, không còn ai đứng ngoài try/catch đồng bộ để bắt hộ nữa. */
    private void writeAsync(DkmtTelemetry telemetry) {
        try {
            writer.write(telemetry);
        } catch (Throwable e) {
            self.warn("Không ghi được tin ĐKMT xuống DB (payload thô đã được ghi ở dòng trên)", e);
        }
    }

    /** RejectedExecutionHandler cho writeExecutor: chỉ gọi tới khi luồng đang bận VÀ hàng đợi
     *  (capacity 1) cũng đã đầy — tức có ít nhất 2 tin đang chờ xử lý. Bỏ tin đang chờ (cũ hơn),
     *  nhường chỗ cho tin vừa tới, và LOG lại: im lặng bỏ tin sẽ khiến một DB đứng lâu không ai
     *  biết, đúng lỗ hổng I1 muốn vá. */
    private static void dropOldestAndLog(Runnable task, ThreadPoolExecutor executor) {
        if (executor.isShutdown()) {
            self.warn("Bỏ tin ĐKMT vì writeExecutor đang tắt (shutdown)");
            return;
        }
        executor.getQueue().poll();
        self.warn("Hàng đợi ghi ĐKMT đầy (DB đang chậm hoặc đứng) — đã bỏ số đo cũ để ưu tiên tin mới nhất");
        try {
            executor.execute(task);
        } catch (RejectedExecutionException giveUp) {
            self.warn("Không thể xếp lịch ghi ĐKMT dù đã dọn hàng đợi", giveUp);
        }
    }

    /** Dừng backend/broker: đợi một khoảng ngắn để tin đang ghi dở (nếu có) kịp hoàn tất, tránh mất
     *  nốt tin cuối; không đợi vô hạn vì DB có thể đang đứng thật. */
    @PreDestroy
    public void shutdown() {
        writeExecutor.shutdown();
        try {
            if (!writeExecutor.awaitTermination(5, TimeUnit.SECONDS)) {
                writeExecutor.shutdownNow();
            }
        } catch (InterruptedException e) {
            writeExecutor.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }

    /** Chưa biết KIZA gửi text hay nhị phân: decode UTF-8 nghiêm ngặt, không được thì trả hex —
     *  ép nhị phân thành chuỗi UTF-8 sẽ ra ký tự rác và làm chẩn đoán định dạng sai hướng. Sau đó
     *  escape \r/\n (payload có thể chèn để giả một dòng log khác — log forging) rồi cắt bớt nếu
     *  quá dài (M5/I5: chặn client dùng payload khổng lồ để làm đầy ổ đĩa). */
    private static String render(byte[] payload) {
        String safe = escapeControlChars(decode(payload));
        return truncate(safe, payload.length);
    }

    private static String decode(byte[] payload) {
        try {
            return StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(payload))
                .toString();
        } catch (CharacterCodingException e) {
            return "0x" + HexFormat.of().formatHex(payload);
        }
    }

    private static String escapeControlChars(String text) {
        return text.replace("\r", "\\r").replace("\n", "\\n");
    }

    private static String truncate(String text, int originalByteCount) {
        if (text.length() <= MAX_RENDERED_CHARS) {
            return text;
        }
        return text.substring(0, MAX_RENDERED_CHARS) + "…[cắt bớt, tổng " + originalByteCount + " byte]";
    }

    /** Moquette báo lỗi vòng lặp session ở đây; AbstractInterceptHandler không cài sẵn. Nuốt lỗi
     *  im lặng sẽ khiến broker "chết thầm" — phải log ra. */
    @Override
    public void onSessionLoopError(Throwable error) {
        self.error("Lỗi session loop của MQTT broker", error);
    }
}
