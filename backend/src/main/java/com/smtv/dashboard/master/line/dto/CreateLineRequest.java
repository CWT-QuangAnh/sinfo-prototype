package com.smtv.dashboard.master.line.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Create payload. {@code code} immutable + uppercase business key; new lines are ACTIVE. */
public record CreateLineRequest(
    @NotBlank @Pattern(regexp = "^[A-Z0-9_-]+$") @Size(min = 2, max = 50) String code,
    @NotBlank @Size(min = 1, max = 200) String nameVi,
    @Size(max = 200) String nameJa
) {}
