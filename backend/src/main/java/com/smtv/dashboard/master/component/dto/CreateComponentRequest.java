package com.smtv.dashboard.master.component.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Create payload. {@code code} immutable + uppercase business key (wider 100-char limit); new
 * components are ACTIVE. The three FK ids are optional and validated for existence in the service. */
public record CreateComponentRequest(
    @NotBlank @Pattern(regexp = "^[A-Z0-9_-]+$") @Size(min = 2, max = 100) String code,
    @NotBlank @Size(min = 1, max = 300) String nameVi,
    @Size(max = 300) String nameJa,
    @Size(max = 100) String drawingNo,
    Long supplierId,
    Long categoryId,
    Long customerId
) {}
