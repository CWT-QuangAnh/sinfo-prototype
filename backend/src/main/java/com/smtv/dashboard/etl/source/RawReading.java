package com.smtv.dashboard.etl.source;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Source-agnostic single reading emitted by any {@link IngestionSource} (Excel today, IoT later).
 *
 * <p>{@code naturalKey} is the business-unique identity the source guarantees per logical reading;
 * it is the upsert key. {@code sourceRowHash} is a SHA-256 over the normalized row content used to
 * detect "same key, changed value". {@code value} is {@code null} for non-numeric readings;
 * {@code rawJudgment} carries the original ○/×/△ symbol when present.
 */
public record RawReading(
    String sourceType,
    String naturalKey,
    String drawingCode,
    String lotNo,
    String dimensionCode,
    Integer cavityNo,
    int measureSeq,
    BigDecimal value,
    String rawJudgment,
    LocalDate measuredAt,
    String sourceFilePath,
    String sourceRowHash
) {}
