package com.smtv.dashboard.master.supplier.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Update payload. {@code code} is intentionally absent (immutable). {@code version} is mandatory
 * and drives optimistic-lock conflict detection. */
public record UpdateSupplierRequest(
    @NotBlank @Size(min = 1, max = 200) String nameVi,
    @Size(max = 200) String nameJa,
    @Size(max = 100) String contactName,
    @Email @Size(max = 200) String contactEmail,
    @Size(max = 50) String contactPhone,
    @Size(max = 500) String address,
    @NotBlank String status,
    @NotNull Integer version
) {}
