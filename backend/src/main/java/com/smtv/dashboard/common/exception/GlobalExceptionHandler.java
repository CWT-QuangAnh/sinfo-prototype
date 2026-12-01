package com.smtv.dashboard.common.exception;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.ApiError;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.List;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    private final MessageSource messageSource;

    public GlobalExceptionHandler(MessageSource messageSource) {
        this.messageSource = messageSource;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleValidation(MethodArgumentNotValidException ex) {
        List<ApiError.Detail> details = ex.getBindingResult().getFieldErrors().stream()
            .map(fe -> new ApiError.Detail(
                fe.getField(),
                fe.getDefaultMessage(),
                resolveMessage(fe.getDefaultMessage())))
            .toList();
        ApiError err = new ApiError("VALIDATION_FAILED",
            "error.validation.failed",
            resolveMessage("error.validation.failed"),
            details);
        return ResponseEntity.badRequest().body(ApiEnvelope.error(err));
    }

    /**
     * An unknown enum value in a query filter or request body (e.g. {@code ?status=BOGUS}),
     * surfaced by {@link com.smtv.dashboard.common.util.Enums#parse}. Mapped to 400 with the shared
     * {@code VALIDATION_FAILED} code. Note: this is deliberately a NARROW, typed exception — a raw
     * {@link IllegalArgumentException} from genuine server-side code is intentionally NOT caught
     * here, so it surfaces as a logged 500 rather than being masked as a client bad-request.
     */
    @ExceptionHandler(InvalidEnumValueException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleInvalidEnum(InvalidEnumValueException ex) {
        return ResponseEntity.badRequest()
            .body(ApiEnvelope.error(ApiError.of("VALIDATION_FAILED",
                "error.validation.failed",
                resolveMessage("error.validation.failed"))));
    }

    /**
     * A malformed date/time request param (e.g. {@code ?month=foo} failing {@code YearMonth.parse})
     * is a client error, not a server bug — return a 400 envelope, not a logged 500.
     */
    @ExceptionHandler(java.time.format.DateTimeParseException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleDateTimeParse(java.time.format.DateTimeParseException ex) {
        return ResponseEntity.badRequest()
            .body(ApiEnvelope.error(ApiError.of("VALIDATION_FAILED",
                "error.validation.failed",
                resolveMessage("error.validation.failed"))));
    }

    /**
     * A malformed/unparsable request body — most commonly an unknown enum name landing on a
     * field typed as a Java {@code enum} (e.g. {@code "iqcOkTargetOp": "BETWEEN"}), which Jackson
     * rejects during deserialization before the object even reaches bean validation. Mapped to the
     * same 400 {@code VALIDATION_FAILED} contract as {@link MethodArgumentNotValidException}, since
     * this is a client input error, not a server bug.
     */
    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleUnreadableBody(
            org.springframework.http.converter.HttpMessageNotReadableException ex) {
        return ResponseEntity.badRequest()
            .body(ApiEnvelope.error(ApiError.of("VALIDATION_FAILED",
                "error.validation.failed",
                resolveMessage("error.validation.failed"))));
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleNotFound(ResourceNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
            .body(ApiEnvelope.error(ApiError.of(ex.errorCode(), ex.messageKey(), resolveMessage(ex.messageKey()))));
    }

    @ExceptionHandler(DuplicateException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleDuplicate(DuplicateException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
            .body(ApiEnvelope.error(ApiError.of(ex.errorCode(), ex.messageKey(), resolveMessage(ex.messageKey()))));
    }

    /**
     * A DB constraint violation that the app-level checks didn't catch — most commonly the unique
     * constraint backstopping a non-atomic {@code existsByCode}+{@code save} under concurrency.
     * Surfaced as 409 (a conflict the caller can retry) rather than falling through to a 500. The
     * underlying SQL is never leaked.
     */
    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleDataIntegrity(
            org.springframework.dao.DataIntegrityViolationException ex) {
        log.warn("Data integrity violation: {}", ex.getMostSpecificCause().getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT)
            .body(ApiEnvelope.error(ApiError.of("DATA_CONFLICT",
                "error.data.conflict",
                resolveMessage("error.data.conflict"))));
    }

    /**
     * Optimistic-locking conflict (stale {@code version} on update). Surfaced as 409 so a client
     * editing a row that changed underneath it gets a deterministic conflict instead of silently
     * winning or seeing a 500. Shared by every master/transactional module that uses {@code @Version}.
     */
    @ExceptionHandler(org.springframework.orm.ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleOptimisticLock(
            org.springframework.orm.ObjectOptimisticLockingFailureException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
            .body(ApiEnvelope.error(ApiError.of("VALIDATION_VERSION_CONFLICT",
                "error.version.conflict",
                resolveMessage("error.version.conflict"))));
    }

    /**
     * The multipart layer rejected an upload exceeding spring.servlet.multipart.max-file-size before
     * our AttachmentValidator could run. Surface the same friendly 422 + messageKey as the validator.
     */
    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleMaxUpload(
            org.springframework.web.multipart.MaxUploadSizeExceededException ex) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
            .body(ApiEnvelope.error(ApiError.of("ATTACHMENT_TOO_LARGE",
                "attachment.error.tooLarge",
                resolveMessage("attachment.error.tooLarge"))));
    }

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleBusiness(BusinessException ex) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
            .body(ApiEnvelope.error(ApiError.of(ex.errorCode(), ex.messageKey(), resolveMessage(ex.messageKey()))));
    }

    @ExceptionHandler(ConflictException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleConflict(ConflictException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
            .body(ApiEnvelope.error(ApiError.of(ex.errorCode(), ex.messageKey(), resolveMessage(ex.messageKey()))));
    }

    @ExceptionHandler(org.springframework.security.authentication.LockedException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleLocked(
            org.springframework.security.authentication.LockedException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
            .body(ApiEnvelope.error(ApiError.of("AUTH_ACCOUNT_LOCKED",
                "error.auth.account_locked",
                resolveMessage("error.auth.account_locked"))));
    }

    @ExceptionHandler(org.springframework.security.authentication.DisabledException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleDisabled(
            org.springframework.security.authentication.DisabledException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
            .body(ApiEnvelope.error(ApiError.of("AUTH_ACCOUNT_DISABLED",
                "error.auth.account_disabled",
                resolveMessage("error.auth.account_disabled"))));
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleAuth(AuthenticationException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
            .body(ApiEnvelope.error(ApiError.of("AUTH_INVALID_CREDENTIALS",
                "error.auth.invalid_credentials",
                resolveMessage("error.auth.invalid_credentials"))));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiEnvelope<Void>> handleForbidden(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
            .body(ApiEnvelope.error(ApiError.of("AUTHZ_FORBIDDEN",
                "error.authz.forbidden",
                resolveMessage("error.authz.forbidden"))));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiEnvelope<Void>> handleGeneric(Exception ex) {
        log.error("Unhandled exception", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
            .body(ApiEnvelope.error(ApiError.of("SYSTEM_INTERNAL_ERROR",
                "error.system.internal",
                resolveMessage("error.system.internal"))));
    }

    private String resolveMessage(String key) {
        try {
            return messageSource.getMessage(key, null, LocaleContextHolder.getLocale());
        } catch (org.springframework.context.NoSuchMessageException e) {
            log.warn("Missing i18n message for key {}", key);
            return key;
        }
    }
}
