package com.smtv.dashboard.common.exception;

public class BusinessException extends RuntimeException {
    private final String errorCode;
    private final String messageKey;

    public BusinessException(String errorCode, String messageKey, String message) {
        super(message);
        this.errorCode = errorCode;
        this.messageKey = messageKey;
    }

    public String errorCode() { return errorCode; }
    public String messageKey() { return messageKey; }
}
