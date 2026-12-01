package com.smtv.dashboard.ipqc.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.ipqc.api.dto.IpqcSummaryDto;
import com.smtv.dashboard.ipqc.query.IpqcSummaryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** IPQC wall-summary aggregates ({@code /api/dashboard/ipqc}). Reads authenticated (any role). */
@RestController
@RequestMapping("/api/dashboard/ipqc")
public class IpqcDashboardController {

    private final IpqcSummaryService summary;

    public IpqcDashboardController(IpqcSummaryService summary) {
        this.summary = summary;
    }

    @GetMapping("/summary")
    public ApiEnvelope<IpqcSummaryDto> summary(@RequestParam(required = false) String month) {
        return ApiEnvelope.ok(summary.forMonth(month));
    }
}
