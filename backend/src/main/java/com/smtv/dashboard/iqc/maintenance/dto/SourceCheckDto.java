package com.smtv.dashboard.iqc.maintenance.dto;

import com.smtv.dashboard.iqc.maintenance.FileStatus;

import java.util.List;

public record SourceCheckDto(String sourceFilePath, FileStatus fileStatus,
                             List<LotRefDto> lotsInFile, List<ToleranceMismatchDto> toleranceMismatches,
                             long attachmentCount) {}
