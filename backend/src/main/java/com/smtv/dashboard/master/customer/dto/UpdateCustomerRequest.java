package com.smtv.dashboard.master.customer.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Update payload. {@code code} is intentionally absent (immutable). {@code version} is mandatory
 * and drives optimistic-lock conflict detection. */
public record UpdateCustomerRequest(
    @NotBlank @Size(min = 1, max = 200) String nameVi,
    @Size(max = 200) String nameJa,
    @Size(max = 2) String country,
    @NotBlank String status,
    @NotNull Integer version
) {}
