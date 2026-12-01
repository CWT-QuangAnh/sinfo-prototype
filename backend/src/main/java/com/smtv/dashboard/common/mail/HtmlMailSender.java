package com.smtv.dashboard.common.mail;

import java.util.List;

/**
 * Transport-agnostic sender for a single HTML email. Two implementations are wired by the
 * {@code smtv.mail.provider} switch: {@link SmtpMailSender} (default, classic SMTP via
 * {@code JavaMailSender} — used by MailHog/GreenMail in dev/test and any plain SMTP relay) and
 * {@link GraphMailSender} (Microsoft Graph {@code sendMail}, app-only OAuth2 — sends as a real
 * Microsoft 365 / Exchange Online mailbox without SMTP basic auth, which M365 disables by default).
 *
 * <p>{@code from} is the sender mailbox: for SMTP it is the envelope From; for Graph it is the
 * user the registered app holds {@code Mail.Send} for. Implementations propagate failures (the
 * caller — {@code NgAlertService} — decides retry semantics); never swallow here.
 */
public interface HtmlMailSender {

    void send(String from, List<String> to, String subject, String htmlBody) throws Exception;
}
