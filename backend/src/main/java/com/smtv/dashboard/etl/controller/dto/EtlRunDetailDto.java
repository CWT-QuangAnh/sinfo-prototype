package com.smtv.dashboard.etl.controller.dto;

import com.smtv.dashboard.etl.audit.EtlRunLog;

public record EtlRunDetailDto(EtlRunDto run, String errorsJson) {
    public static EtlRunDetailDto from(EtlRunLog r) {
        return new EtlRunDetailDto(EtlRunDto.from(r), r.getErrorsJson());
    }
}
