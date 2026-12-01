package com.smtv.dashboard.master.ipqccode.dto;

import java.time.Instant;

public record IpqcCodeDto(
    Long id,
    String code,
    String name,
    String model,
    String bobin,
    String machine,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
