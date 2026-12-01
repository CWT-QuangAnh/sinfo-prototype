package com.smtv.dashboard.plan.dto;

import java.util.List;

/** The lô list behind one Block-06 day cell. {@code date} is ISO "2026-07-21"; {@code vertical} is
 *  "IQC" or "OQC" — echoed back so a late response can never be rendered under the wrong header. */
public record PlanDayLotsDto(String date, String vertical, List<PlanDayLotDto> lots) {}
