package com.smtv.dashboard.common.graph;

import com.azure.core.credential.TokenCredential;
import com.azure.identity.ClientSecretCredentialBuilder;
import com.azure.identity.UsernamePasswordCredentialBuilder;
import com.microsoft.graph.serviceclient.GraphServiceClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Builds the shared Microsoft Graph {@link TokenCredential} from {@link GraphProperties#authMode()}.
 * App-only = client-credentials ({@code ClientSecretCredential}); password = ROPC public-client
 * ({@code UsernamePasswordCredential}). Validation is fail-loud at startup so a half-configured mode
 * never reaches a live Graph call. This class also exposes the single shared
 * {@code GraphServiceClient} bean consumed by both the mail sender and the OneDrive ETL provider.
 */
@Configuration
public class GraphClientConfig {

    /** Select + build the credential for the configured auth-mode. Static + package-visible so the
     *  selection/validation logic is unit-testable without a Spring context or a live tenant. */
    static TokenCredential buildCredential(GraphProperties props) {
        if (isBlank(props.tenantId()) || isBlank(props.clientId())) {
            throw new IllegalStateException(
                "smtv.graph requires tenant-id and client-id");
        }
        String mode = props.authMode();
        return switch (mode) {
            case "app-only" -> {
                if (isBlank(props.clientSecret())) {
                    throw new IllegalStateException(
                        "smtv.graph.auth-mode=app-only requires smtv.graph.client-secret");
                }
                yield new ClientSecretCredentialBuilder()
                    .tenantId(props.tenantId())
                    .clientId(props.clientId())
                    .clientSecret(props.clientSecret())
                    .build();
            }
            case "password" -> {
                if (isBlank(props.username())) {
                    throw new IllegalStateException(
                        "smtv.graph.auth-mode=password requires smtv.graph.username");
                }
                if (isBlank(props.password())) {
                    throw new IllegalStateException(
                        "smtv.graph.auth-mode=password requires smtv.graph.password");
                }
                yield new UsernamePasswordCredentialBuilder()
                    .tenantId(props.tenantId())
                    .clientId(props.clientId())
                    .username(props.username())
                    .password(props.password())
                    .build();
            }
            default -> throw new IllegalStateException(
                "smtv.graph.auth-mode must be 'app-only' or 'password', got: " + mode);
        };
    }

    /** The single shared Graph client used by BOTH the mail sender and the OneDrive ETL provider.
     *  Gated on a non-empty client-id: {@code @ConditionalOnProperty} would match the present-but-empty
     *  default, so an SMTP-only / SMB-only deployment must NOT build a Graph client with blank creds. */
    @Bean
    @ConditionalOnExpression("'${smtv.graph.client-id:}' != ''")
    public GraphServiceClient graphServiceClient(GraphProperties props) {
        return new GraphServiceClient(buildCredential(props), "https://graph.microsoft.com/.default");
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
