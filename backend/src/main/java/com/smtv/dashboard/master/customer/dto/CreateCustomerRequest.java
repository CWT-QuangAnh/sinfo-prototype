package com.smtv.dashboard.master.customer.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Create payload. {@code code} is immutable after creation (no field on the update request) and
 * must be an uppercase business key. {@code status} is not client-settable on create — new
 * customers are always ACTIVE. */
public record CreateCustomerRequest(
    @NotBlank @Pattern(regexp = "^[A-Z0-9_-]+$") @Size(min = 2, max = 50) String code,
    @NotBlank @Size(min = 1, max = 200) String nameVi,
    @Size(max = 200) String nameJa,
    @Size(max = 2) String country
) {}
