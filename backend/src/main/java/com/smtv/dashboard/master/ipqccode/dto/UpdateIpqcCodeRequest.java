package com.smtv.dashboard.master.ipqccode.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateIpqcCodeRequest(
    @NotBlank @Size(max = 100) String code,
    @Size(max = 200) String name,
    @Size(max = 60) String model,
    @Size(max = 60) String bobin,
    @NotBlank @Size(max = 8) String machine,
    @NotBlank String status,
    @NotNull Integer version
) {}
