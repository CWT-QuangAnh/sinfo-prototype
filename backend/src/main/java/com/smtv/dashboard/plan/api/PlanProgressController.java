package com.smtv.dashboard.plan.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.plan.PlanProgressService;
import com.smtv.dashboard.plan.PlanVertical;
import com.smtv.dashboard.plan.dto.PlanDayLotsDto;
import com.smtv.dashboard.plan.dto.PlanProgressDto;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.Locale;

/** Cross-vertical Block-06 ("Số lô đo theo kế hoạch") feed. Reads authenticated (any role). */
@RestController
@RequestMapping("/api/dashboard")
public class PlanProgressController {

    private final PlanProgressService service;

    public PlanProgressController(PlanProgressService service) {
        this.service = service;
    }

    @GetMapping("/plan-progress")
    public ApiEnvelope<PlanProgressDto> planProgress(@RequestParam(required = false) String month) {
        // null/blank month → latest measured month (wall queries with no month).
        return ApiEnvelope.ok(service.forMonth(month));
    }

    /** Drill-down behind one day cell: the lô the day's Plan/Done numbers were counted from. */
    @GetMapping("/plan-progress/day-lots")
    public ApiEnvelope<PlanDayLotsDto> dayLots(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam String vertical) {
        // Uppercased first so "iqc" from a hand-typed URL is served, not answered with a 400.
        PlanVertical v = Enums.parse(PlanVertical.class,
            vertical == null ? null : vertical.toUpperCase(Locale.ROOT), "vertical");
        return ApiEnvelope.ok(service.lotsForDay(date, v));
    }
}
