package com.smtv.dashboard.plan.dto;

import java.util.List;

/** Block-06 ("Số lô đo theo kế hoạch") payload: one entry per day, newest-first. */
public record PlanProgressDto(List<PlanDayDto> days) {}
