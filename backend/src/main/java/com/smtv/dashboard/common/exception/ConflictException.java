package com.smtv.dashboard.common.exception;

/** A business rule refuses the request because of the current state (HTTP 409, not 422). */
public class ConflictException extends BusinessException {
    public ConflictException(String errorCode, String messageKey, String message) {
        super(errorCode, messageKey, message);
    }
}
