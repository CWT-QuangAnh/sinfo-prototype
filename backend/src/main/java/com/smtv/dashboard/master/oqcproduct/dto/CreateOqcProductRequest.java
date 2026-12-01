package com.smtv.dashboard.master.oqcproduct.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** All product fields are required — an admin-registered row must carry complete information.
 *  (Ingest-created rows are inserted directly and only bound by the DB's at-least-one-code CHECK.) */
public record CreateOqcProductRequest(
    @NotBlank @Size(max = 200) String componentName,
    @NotBlank @Size(max = 100) String componentCode,
    @NotBlank @Size(max = 100) String customerPartCode,
    @NotBlank @Size(max = 100) String model,
    @NotNull Long customerId
) {}
