package com.smtv.dashboard.dkmt.poll;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Turns on Spring scheduling only when Kiza polling is enabled — the app's sole scheduled task,
 *  so scheduling stays off in dev/CI. */
@Configuration
@EnableScheduling
@ConditionalOnProperty(prefix = "smtv.dkmt.kiza", name = "enabled", havingValue = "true")
public class KizaSchedulingConfig {}
