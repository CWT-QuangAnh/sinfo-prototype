package com.smtv.dashboard.etl.source;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.List;

/**
 * A deterministic, in-memory {@link IngestionSource} used to prove the pipeline seam end-to-end
 * without any real file. It emits three readings (one ○, one ×, one △) with stable natural keys
 * and content hashes, so re-reading yields identical data — the basis of the idempotency test.
 */
@Component
public class FakeIngestionSource implements IngestionSource {

    public static final String PARSER_TYPE = "FAKE";
    public static final String FILE_PATH = "fake://demo";
    private static final LocalDate DEMO_DATE = LocalDate.of(2026, 6, 1);

    @Override
    public String parserType() { return PARSER_TYPE; }

    @Override
    public String filePath() { return FILE_PATH; }

    @Override
    public List<RawReading> read() {
        return List.of(
            reading("FAKE-1", "DRW-001", "LOT-A", "D1", 1, 1, new BigDecimal("10.000000"), "○"),
            reading("FAKE-2", "DRW-001", "LOT-A", "D1", 2, 2, new BigDecimal("12.500000"), "×"),
            reading("FAKE-3", "DRW-001", "LOT-A", "D2", 1, 1, new BigDecimal("9.900000"),  "△")
        );
    }

    private RawReading reading(String key, String drawing, String lot, String dim,
                               int cavity, int seq, BigDecimal value, String symbol) {
        String content = String.join("|", key, drawing, lot, dim,
            String.valueOf(cavity), String.valueOf(seq), value.toPlainString(), symbol);
        return new RawReading(PARSER_TYPE, key, drawing, lot, dim, cavity, seq,
            value, symbol, DEMO_DATE, FILE_PATH, sha256(content));
    }

    static String sha256(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
