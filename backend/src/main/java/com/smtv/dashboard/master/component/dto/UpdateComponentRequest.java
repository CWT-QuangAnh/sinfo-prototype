package com.smtv.dashboard.master.component.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Update payload. {@code code} absent (immutable); {@code version} drives optimistic locking. The
 * FK ids are editable and re-validated for existence in the service. */
public record UpdateComponentRequest(
    @NotBlank @Size(min = 1, max = 300) String nameVi,
    @Size(max = 300) String nameJa,
    @Size(max = 100) String drawingNo,
    Long supplierId,
    Long categoryId,
    Long customerId,
    @NotBlank String status,
    @NotNull Integer version
) {}
