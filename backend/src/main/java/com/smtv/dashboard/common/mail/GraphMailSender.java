package com.smtv.dashboard.common.mail;

import com.microsoft.graph.models.BodyType;
import com.microsoft.graph.models.EmailAddress;
import com.microsoft.graph.models.ItemBody;
import com.microsoft.graph.models.Message;
import com.microsoft.graph.models.Recipient;
import com.microsoft.graph.serviceclient.GraphServiceClient;
import com.microsoft.graph.users.item.sendmail.SendMailPostRequestBody;
import com.smtv.dashboard.common.graph.GraphProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Sends mail via Microsoft Graph {@code POST /users/{from}/sendMail} using the shared
 * {@link GraphServiceClient} injected from {@code GraphClientConfig} (app-only or password/ROPC,
 * configured under {@code smtv.graph.*}). No SMTP basic auth — the modern-auth path for Microsoft 365 /
 * Exchange Online, which disables SMTP AUTH by default.
 *
 * <p>Active only when {@code smtv.mail.provider=graph}; the {@code from} mailbox (= {@code
 * smtv.alert.from-address}) must be a real mailbox the registered app holds {@code Mail.Send} for.
 */
@Component
@ConditionalOnProperty(name = "smtv.mail.provider", havingValue = "graph")
public class GraphMailSender implements HtmlMailSender {

    private final GraphServiceClient graph;

    public GraphMailSender(GraphServiceClient graph, GraphProperties props,
                           @Value("${smtv.alert.from-address:}") String fromAddress) {
        this.graph = graph;
        // ROPC/password mode sends AS the signed-in user only; a from-address that isn't the ROPC
        // account would 403 at send time. Fail loud at startup instead of at the first NG alert.
        if ("password".equals(props.authMode())
                && !fromAddress.equalsIgnoreCase(props.username())) {
            throw new IllegalStateException(
                "smtv.mail.provider=graph with smtv.graph.auth-mode=password sends as the signed-in "
                + "ROPC user only; smtv.alert.from-address (" + fromAddress
                + ") must equal smtv.graph.username (" + props.username() + ")");
        }
    }

    @Override
    public void send(String from, List<String> to, String subject, String htmlBody) {
        graph.users().byUserId(from).sendMail().post(buildBody(to, subject, htmlBody));
    }

    /** Build the Graph sendMail payload: an HTML message addressed to every recipient. Saved to the
     *  sender's Sent Items so the send is auditable in the mailbox. Package-private + static so the
     *  payload shape is unit-testable without a live tenant. */
    static SendMailPostRequestBody buildBody(List<String> to, String subject, String htmlBody) {
        ItemBody body = new ItemBody();
        body.setContentType(BodyType.Html);
        body.setContent(htmlBody);

        Message message = new Message();
        message.setSubject(subject);
        message.setBody(body);
        message.setToRecipients(to.stream().map(GraphMailSender::recipient).toList());

        SendMailPostRequestBody request = new SendMailPostRequestBody();
        request.setMessage(message);
        request.setSaveToSentItems(true);
        return request;
    }

    private static Recipient recipient(String address) {
        EmailAddress email = new EmailAddress();
        email.setAddress(address);
        Recipient recipient = new Recipient();
        recipient.setEmailAddress(email);
        return recipient;
    }
}
