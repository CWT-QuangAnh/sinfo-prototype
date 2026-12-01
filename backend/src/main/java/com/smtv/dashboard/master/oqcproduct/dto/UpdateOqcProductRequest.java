package com.smtv.dashboard.master.oqcproduct.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** All product fields are required (mirrors {@link CreateOqcProductRequest}); an edit must keep the
 *  row complete. */
public record UpdateOqcProductRequest(
    @NotBlank @Size(max = 200) String componentName,
    @NotBlank @Size(max = 100) String componentCode,
    @NotBlank @Size(max = 100) String customerPartCode,
    @NotBlank @Size(max = 100) String model,
    @NotNull Long customerId,
    @NotBlank String status,
    @NotNull Integer version
) {}
