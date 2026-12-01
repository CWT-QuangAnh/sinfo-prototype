package com.smtv.dashboard.claim.api.dto;

import java.time.LocalDate;

public record ComplaintRowDto(
    Long id, Integer stt, String productCode, String customerPartCode, String defectName,
    String customerName, String customerCode, LocalDate occurredDate, String lotNo,
    String rateText, Long rateNum, Long rateDen,
    String category, int occurrenceCount, Integer totalMonth, Integer totalYear) {}
