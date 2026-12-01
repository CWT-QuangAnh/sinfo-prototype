package com.smtv.dashboard.master.line.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Update payload. {@code code} absent (immutable); {@code version} drives optimistic locking. */
public record UpdateLineRequest(
    @NotBlank @Size(min = 1, max = 200) String nameVi,
    @Size(max = 200) String nameJa,
    @NotBlank String status,
    @NotNull Integer version
) {}
