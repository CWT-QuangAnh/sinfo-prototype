package com.smtv.dashboard.ph.api.dto;

import java.time.Instant;

/** Wall pH readout. {@code stpRange}/{@code wwtpRange} are the configured bounds pre-formatted as
 *  {@code "5-9"} so the wall label and the alert flag can never disagree. */
public record PhSummaryDto(
    Instant readAt,
    Double phStpValue, boolean stpAlert, String stpRange,
    Double phWwtpValue, boolean wwtpAlert, String wwtpRange) {}
