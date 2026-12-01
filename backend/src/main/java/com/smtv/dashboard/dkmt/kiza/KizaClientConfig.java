package com.smtv.dashboard.dkmt.kiza;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

/** Wires the Kiza HTTP client only when polling is enabled, so dev/CI never construct a client or
 *  touch the network. */
@Configuration
@ConditionalOnProperty(prefix = "smtv.dkmt.kiza", name = "enabled", havingValue = "true")
public class KizaClientConfig {

    @Bean
    public RestClient kizaRestClient(KizaProperties props) {
        return RestClient.builder().baseUrl(props.baseUrl()).build();
    }

    @Bean
    public KizaClient kizaClient(RestClient kizaRestClient, KizaProperties props) {
        return new KizaClient(kizaRestClient, props);
    }
}
