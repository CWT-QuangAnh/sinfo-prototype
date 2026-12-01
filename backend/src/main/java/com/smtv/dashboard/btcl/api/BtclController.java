package com.smtv.dashboard.btcl.api;

import com.smtv.dashboard.btcl.api.dto.BtclIncidentRowDto;
import com.smtv.dashboard.btcl.query.BtclQueryService;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** BTCL/TTCL incident list ({@code /api/btcl}). Reads authenticated (any role), view-only.
 *  Plain list envelope (dataset is tiny) — filters apply server-side; FE also filters client-side. */
@RestController
@RequestMapping("/api/btcl")
public class BtclController {
    private final BtclQueryService query;

    public BtclController(BtclQueryService query) { this.query = query; }

    @GetMapping
    public ApiEnvelope<List<BtclIncidentRowDto>> list(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String supplier,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search) {
        return ApiEnvelope.ok(query.list(type, supplier, category, search));
    }
}
