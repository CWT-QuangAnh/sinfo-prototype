package com.smtv.dashboard.master.defecttype.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Update payload. {@code code} absent (immutable); {@code version} drives optimistic locking.
 * {@code causeGroup} is editable. */
public record UpdateDefectTypeRequest(
    @NotBlank @Size(min = 1, max = 200) String nameVi,
    @Size(max = 200) String nameJa,
    @NotBlank @Pattern(regexp = "DESIGN|PRODUCTION|SUPPLIER") String causeGroup,
    @NotBlank String status,
    @NotNull Integer version
) {}
