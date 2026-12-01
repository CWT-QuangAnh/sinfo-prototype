package com.smtv.dashboard.master.iqccomponent.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Name optional (descriptive); code required; at least one supplier (NCC) required. */
public record CreateIqcComponentRequest(
    @Size(max = 200) String name,
    @NotBlank @Size(max = 100) String code,
    @NotEmpty List<Long> supplierIds
) {}
