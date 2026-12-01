package com.smtv.dashboard;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.context.annotation.Bean;

import java.time.Clock;

@SpringBootApplication
@ConfigurationPropertiesScan
public class DashboardApplication {
    public static void main(String[] args) {
        SpringApplication.run(DashboardApplication.class, args);
    }

    /** Default wall clock — injected where "now" must be overridable in tests (e.g. OQC waitingCount). */
    @Bean
    Clock systemClock() {
        return Clock.systemDefaultZone();
    }
}
