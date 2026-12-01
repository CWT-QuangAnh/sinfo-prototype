package com.smtv.dashboard.iqc.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.iqc.api.dto.IqcLotCardDto;
import com.smtv.dashboard.iqc.api.dto.IqcSummaryDto;
import com.smtv.dashboard.iqc.query.IqcLotCardService;
import com.smtv.dashboard.iqc.query.IqcSummaryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** IQC dashboard aggregates ({@code /api/dashboard/iqc}). Reads authenticated (any role). */
@RestController
@RequestMapping("/api/dashboard/iqc")
public class IqcDashboardController {

    private final IqcSummaryService summaryService;
    private final IqcLotCardService lotCardService;

    public IqcDashboardController(IqcSummaryService summaryService, IqcLotCardService lotCardService) {
        this.summaryService = summaryService;
        this.lotCardService = lotCardService;
    }

    @GetMapping("/summary")
    public ApiEnvelope<IqcSummaryDto> summary(@RequestParam(required = false) String month) {
        // null/blank month → latest month with data (the wall queries with no month).
        return ApiEnvelope.ok(summaryService.forMonth(month));
    }

    @GetMapping("/lot-cards")
    public ApiEnvelope<List<IqcLotCardDto>> lotCards(@RequestParam(defaultValue = "5") int limit,
                                                     @RequestParam(required = false) String month) {
        // null/blank month → latest month with measured data (the wall passes the current month).
        return ApiEnvelope.ok(lotCardService.recent(limit, month));
    }
}
