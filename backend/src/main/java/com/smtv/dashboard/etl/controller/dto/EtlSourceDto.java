package com.smtv.dashboard.etl.controller.dto;

import com.smtv.dashboard.etl.poll.PolledFileSource;

/** Read-only source status for the Settings UI. Secrets are NEVER included. */
public record EtlSourceDto(String sourceKey, String provider, String folder, String glob) {
    public static EtlSourceDto from(PolledFileSource s) {
        return new EtlSourceDto(s.sourceKey(), s.providerId(), s.folder(), s.glob());
    }
}
