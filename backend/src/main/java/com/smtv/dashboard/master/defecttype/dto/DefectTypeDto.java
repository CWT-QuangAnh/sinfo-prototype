package com.smtv.dashboard.master.defecttype.dto;

import java.time.Instant;

/** API representation of a defect type. {@code status}/{@code causeGroup} are enum names;
 * {@code version} for OCC. */
public record DefectTypeDto(
    Long id,
    String code,
    String nameVi,
    String nameJa,
    String causeGroup,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
