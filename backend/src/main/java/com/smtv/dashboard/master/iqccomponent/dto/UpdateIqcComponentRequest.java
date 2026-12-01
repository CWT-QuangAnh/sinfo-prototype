package com.smtv.dashboard.master.iqccomponent.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record UpdateIqcComponentRequest(
    @Size(max = 200) String name,
    @NotBlank @Size(max = 100) String code,
    @NotEmpty List<Long> supplierIds,
    @NotBlank String status,
    @NotNull Integer version
) {}
