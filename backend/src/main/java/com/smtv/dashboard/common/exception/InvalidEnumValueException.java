package com.smtv.dashboard.common.exception;

/**
 * Thrown when a request supplies a value that is not a member of the target enum — an unknown
 * {@code ?status=} filter or an invalid status in a request body. Mapped to 400 VALIDATION_FAILED.
 *
 * <p>This exists so enum-parse failures are distinct from a genuine server-side
 * {@link IllegalArgumentException} (a real bug), which must still surface as a logged 500 rather
 * than being masked as a client bad-request.
 */
public class InvalidEnumValueException extends RuntimeException {
    private final String field;

    public InvalidEnumValueException(String field, String value) {
        super("Invalid value '" + value + "' for field '" + field + "'");
        this.field = field;
    }

    public String field() {
        return field;
    }
}
