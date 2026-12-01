package com.smtv.dashboard.master.line.dto;

import java.time.Instant;

/** API representation of a production line. {@code status} is the enum name; {@code version} for OCC. */
public record LineDto(
    Long id,
    String code,
    String nameVi,
    String nameJa,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
