package com.smtv.dashboard.master.iqccomponent.dto;

import java.time.Instant;
import java.util.List;

public record IqcComponentDto(
    Long id,
    String name,
    String code,
    String status,
    List<Long> supplierIds,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
