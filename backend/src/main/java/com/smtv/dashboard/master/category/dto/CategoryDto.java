package com.smtv.dashboard.master.category.dto;

import java.time.Instant;

/** API representation of a category. {@code status} is the enum name; {@code version} for OCC. */
public record CategoryDto(
    Long id,
    String code,
    String nameVi,
    String nameJa,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
