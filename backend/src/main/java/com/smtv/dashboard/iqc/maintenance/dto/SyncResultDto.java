package com.smtv.dashboard.iqc.maintenance.dto;

import java.util.List;

public record SyncResultDto(int reingested, List<SyncFailureDto> failed) {}
