package com.smtv.dashboard.master.ipqccode.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Code + machine required; name/model optional (descriptive / ingest-override); bobin optional —
 *  set it to split a PIN code shared by several models (one entry per (pin, bobin) pair). */
public record CreateIpqcCodeRequest(
    @NotBlank @Size(max = 100) String code,
    @Size(max = 200) String name,
    @Size(max = 60) String model,
    @Size(max = 60) String bobin,
    @NotBlank @Size(max = 8) String machine
) {}
