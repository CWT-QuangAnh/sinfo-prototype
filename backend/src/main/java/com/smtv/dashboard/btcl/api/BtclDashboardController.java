package com.smtv.dashboard.btcl.api;

import com.smtv.dashboard.btcl.api.dto.BtclSummaryDto;
import com.smtv.dashboard.btcl.query.BtclSummaryService;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** BTCL wall-tile summary ({@code /api/dashboard/btcl/summary}) — grouped category counts + cross-source gauge ratio. */
@RestController
@RequestMapping("/api/dashboard/btcl")
public class BtclDashboardController {
    private final BtclSummaryService service;

    public BtclDashboardController(BtclSummaryService service) { this.service = service; }

    @GetMapping("/summary")
    public ApiEnvelope<BtclSummaryDto> summary() {
        return ApiEnvelope.ok(service.summary());
    }
}
