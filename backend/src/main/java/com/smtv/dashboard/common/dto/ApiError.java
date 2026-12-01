package com.smtv.dashboard.common.dto;

import java.util.List;

public record ApiError(
    String code,
    String messageKey,
    String message,
    List<Detail> details
) {
    public record Detail(String field, String messageKey, String message) {}

    public static ApiError of(String code, String messageKey, String message) {
        return new ApiError(code, messageKey, message, null);
    }
}
