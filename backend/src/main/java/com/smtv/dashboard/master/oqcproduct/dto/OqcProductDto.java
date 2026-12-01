package com.smtv.dashboard.master.oqcproduct.dto;

import java.time.Instant;

public record OqcProductDto(
    Long id,
    String componentName,
    String componentCode,
    String customerPartCode,
    String model,
    Long customerId,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
