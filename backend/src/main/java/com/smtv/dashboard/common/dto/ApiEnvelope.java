package com.smtv.dashboard.common.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.slf4j.MDC;

import java.time.Instant;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record ApiEnvelope<T>(
    boolean success,
    T data,
    ApiError error,
    PageMeta meta,
    Instant timestamp,
    String traceId
) {
    public static <T> ApiEnvelope<T> ok(T data) {
        return new ApiEnvelope<>(true, data, null, null, Instant.now(), MDC.get("traceId"));
    }

    public static <T> ApiEnvelope<T> ok(T data, PageMeta meta) {
        return new ApiEnvelope<>(true, data, null, meta, Instant.now(), MDC.get("traceId"));
    }

    public static <T> ApiEnvelope<T> error(ApiError error) {
        return new ApiEnvelope<>(false, null, error, null, Instant.now(), MDC.get("traceId"));
    }
}
