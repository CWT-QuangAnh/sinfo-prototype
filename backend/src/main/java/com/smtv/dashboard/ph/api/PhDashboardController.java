package com.smtv.dashboard.ph.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.ph.api.dto.PhSummaryDto;
import com.smtv.dashboard.ph.query.PhSummaryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** PH water-treatment wall-tile summary ({@code /api/dashboard/ph/summary}). */
@RestController
@RequestMapping("/api/dashboard/ph")
public class PhDashboardController {

    private final PhSummaryService service;

    public PhDashboardController(PhSummaryService service) {
        this.service = service;
    }

    @GetMapping("/summary")
    public ApiEnvelope<PhSummaryDto> summary() {
        return ApiEnvelope.ok(service.summary());
    }
}
