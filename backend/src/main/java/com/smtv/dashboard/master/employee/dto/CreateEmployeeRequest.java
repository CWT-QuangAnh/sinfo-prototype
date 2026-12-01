package com.smtv.dashboard.master.employee.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Create payload. {@code code} immutable + uppercase business key; new employees are ACTIVE.
 * {@code userId} optionally links the employee to a login account. */
public record CreateEmployeeRequest(
    @NotBlank @Pattern(regexp = "^[A-Z0-9_-]+$") @Size(min = 2, max = 50) String code,
    @NotBlank @Size(min = 1, max = 200) String fullName,
    @Size(max = 100) String position,
    @Size(max = 100) String department,
    Long userId
) {}
