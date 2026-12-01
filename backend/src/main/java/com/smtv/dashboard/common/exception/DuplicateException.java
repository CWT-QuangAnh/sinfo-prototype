package com.smtv.dashboard.common.exception;

public class DuplicateException extends BusinessException {
    public DuplicateException(String field, String value) {
        super("VALIDATION_DUPLICATE_" + field.toUpperCase(),
              // Each new duplicate field needs a matching error.duplicate.<field> bundle entry (only "code" exists today).
              "error.duplicate." + field,
              field + " already exists: " + value);
    }
}
