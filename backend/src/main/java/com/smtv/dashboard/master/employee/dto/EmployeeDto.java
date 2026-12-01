package com.smtv.dashboard.master.employee.dto;

import java.time.Instant;

/** API representation of an employee. {@code status} is the enum name; {@code version} for OCC. */
public record EmployeeDto(
    Long id,
    String code,
    String fullName,
    String position,
    String department,
    Long userId,
    String status,
    Instant createdAt,
    Instant updatedAt,
    Integer version
) {}
