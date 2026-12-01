package com.smtv.dashboard.auth.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.ApiError;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.MessageSource;
import org.springframework.context.NoSuchMessageException;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;

/**
 * Renders security-filter-chain rejections using the same {@link ApiEnvelope} error contract
 * the {@code GlobalExceptionHandler} uses for controller-level failures. Without this, an
 * unauthenticated/forbidden request rejected by {@code authorizeHttpRequests} would get
 * Spring Security's default empty 401/403, breaking the uniform error envelope clients rely on.
 *
 * <p>Implements both {@link AuthenticationEntryPoint} (missing/invalid token -> 401) and
 * {@link AccessDeniedHandler} (authenticated but lacks role -> 403).
 */
@Component
public class ApiEnvelopeAuthEntryPoint implements AuthenticationEntryPoint, AccessDeniedHandler {

    private final ObjectMapper json;
    private final MessageSource messageSource;

    public ApiEnvelopeAuthEntryPoint(ObjectMapper json, MessageSource messageSource) {
        this.json = json;
        this.messageSource = messageSource;
    }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
                         AuthenticationException authException) throws IOException {
        write(response, HttpStatus.UNAUTHORIZED, "AUTH_UNAUTHENTICATED",
            "error.auth.unauthenticated");
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException accessDeniedException) throws IOException {
        write(response, HttpStatus.FORBIDDEN, "AUTHZ_FORBIDDEN", "error.authz.forbidden");
    }

    private void write(HttpServletResponse response, HttpStatus status, String code, String messageKey)
            throws IOException {
        ApiError error = ApiError.of(code, messageKey, resolveMessage(messageKey));
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        json.writeValue(response.getWriter(), ApiEnvelope.error(error));
    }

    private String resolveMessage(String key) {
        try {
            return messageSource.getMessage(key, null, LocaleContextHolder.getLocale());
        } catch (NoSuchMessageException e) {
            return key;
        }
    }
}
