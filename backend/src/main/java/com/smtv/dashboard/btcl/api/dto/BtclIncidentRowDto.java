package com.smtv.dashboard.btcl.api.dto;

import java.time.LocalDate;

public record BtclIncidentRowDto(
    Long id, String type, LocalDate occurredOn, String partCode, String partName,
    String defectName, String supplierName, String supplierCode, String category, String rateText,
    String evaluation, String origin, String lotNoRaw, Integer occurrenceCount) {}
