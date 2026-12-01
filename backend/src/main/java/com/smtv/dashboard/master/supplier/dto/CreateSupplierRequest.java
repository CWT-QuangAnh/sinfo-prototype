package com.smtv.dashboard.master.supplier.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Create payload. {@code code} is immutable after creation and must be an uppercase business
 * key. {@code status} is not client-settable on create — new suppliers are always ACTIVE. */
public record CreateSupplierRequest(
    @NotBlank @Pattern(regexp = "^[A-Z0-9_-]+$") @Size(min = 2, max = 50) String code,
    @NotBlank @Size(min = 1, max = 200) String nameVi,
    @Size(max = 200) String nameJa,
    @Size(max = 100) String contactName,
    @Email @Size(max = 200) String contactEmail,
    @Size(max = 50) String contactPhone,
    @Size(max = 500) String address
) {}
