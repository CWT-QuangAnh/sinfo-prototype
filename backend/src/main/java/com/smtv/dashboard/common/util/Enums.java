package com.smtv.dashboard.common.util;

import com.smtv.dashboard.common.exception.InvalidEnumValueException;

/** Helpers for parsing enum values that arrive as strings (query filters, request bodies). */
public final class Enums {

    private Enums() {}

    /**
     * Parse a string into an enum constant, returning {@code null} for a {@code null} input and
     * throwing a typed {@link InvalidEnumValueException} (→ 400) — never a raw
     * {@link IllegalArgumentException} (→ 500) — when the value is not a member of {@code type}.
     */
    public static <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
        if (value == null) {
            return null;
        }
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException ex) {
            throw new InvalidEnumValueException(field, value);
        }
    }
}
