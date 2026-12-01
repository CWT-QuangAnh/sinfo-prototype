package com.smtv.dashboard.master.dimension.exception;

import com.smtv.dashboard.common.exception.BusinessException;

/**
 * Raised when a drawing dimension's tolerance band is inconsistent, i.e. {@code tolerance_min}
 * &le; {@code nominal} &le; {@code tolerance_max} does not hold. Caught at the service layer so the
 * client gets a clear 422 with code {@code VALIDATION_TOLERANCE_ORDER} instead of a raw DB
 * check-constraint 500 (the {@code ck_drawing_tolerance} constraint is the backstop).
 */
public class ToleranceOrderException extends BusinessException {
    public ToleranceOrderException() {
        super("VALIDATION_TOLERANCE_ORDER",
              "error.dimension.tolerance_order",
              "tolerance_min must be <= nominal and nominal must be <= tolerance_max");
    }
}
