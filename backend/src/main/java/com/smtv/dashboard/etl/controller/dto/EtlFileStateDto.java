package com.smtv.dashboard.etl.controller.dto;

import com.smtv.dashboard.etl.audit.EtlFileState;

import java.time.Instant;

public record EtlFileStateDto(
    Long id, String filePath, String parserType, String lastHash,
    Instant lastProcessedAt, String lastStatus, int consecutiveFails, boolean enabled
) {
    public static EtlFileStateDto from(EtlFileState s) {
        return new EtlFileStateDto(s.getId(), s.getFilePath(), s.getParserType(), s.getLastHash(),
            s.getLastProcessedAt(), s.getLastStatus(), s.getConsecutiveFails(), s.isEnabled());
    }
}
