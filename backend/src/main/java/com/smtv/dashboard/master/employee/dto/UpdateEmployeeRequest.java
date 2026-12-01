package com.smtv.dashboard.master.employee.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Update payload. {@code code} absent (immutable); {@code version} drives optimistic locking. */
public record UpdateEmployeeRequest(
    @NotBlank @Size(min = 1, max = 200) String fullName,
    @Size(max = 100) String position,
    @Size(max = 100) String department,
    Long userId,
    @NotBlank String status,
    @NotNull Integer version
) {}
