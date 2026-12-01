package com.smtv.dashboard.claim.ingest.model;

import java.time.LocalDate;

/** One valid claim record (a sheet row whose 'SỐ LẦN PHÁT SINH' is numeric). category is CANONICAL
 *  (CLAIM | QUALITY_INFO | COOPERATION) — the parser maps the Vietnamese HẠNG MỤC text. */
public record ParsedClaimRow(
    Integer stt,
    String category,
    String productCode,
    String customerPartCode,
    String defectName,
    String customerName,
    LocalDate occurredDate,
    String lotNo,
    String rateText,
    Long rateNum,
    Long rateDen,
    int occurrenceCount,
    Integer totalMonth,
    Integer totalYear,
    int rowIndex) {}
