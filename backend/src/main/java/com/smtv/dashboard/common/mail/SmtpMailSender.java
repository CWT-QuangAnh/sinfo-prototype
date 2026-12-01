package com.smtv.dashboard.common.mail;

import jakarta.mail.internet.MimeMessage;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Classic SMTP transport over Spring's {@link JavaMailSender}. The default {@link HtmlMailSender}
 * (active when {@code smtv.mail.provider} is unset or {@code smtp}) — used by MailHog in dev,
 * GreenMail in tests, and any plain SMTP relay in prod. For Microsoft 365 mailboxes prefer
 * {@link GraphMailSender} ({@code smtv.mail.provider=graph}), since M365 disables SMTP AUTH by default.
 */
@Component
@ConditionalOnProperty(name = "smtv.mail.provider", havingValue = "smtp", matchIfMissing = true)
public class SmtpMailSender implements HtmlMailSender {

    private final JavaMailSender mailSender;

    public SmtpMailSender(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    @Override
    public void send(String from, List<String> to, String subject, String htmlBody) throws Exception {
        MimeMessage msg = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(msg, false, "UTF-8");
        helper.setFrom(from);
        helper.setTo(to.toArray(new String[0]));
        helper.setSubject(subject);
        helper.setText(htmlBody, true);
        mailSender.send(msg);
    }
}
