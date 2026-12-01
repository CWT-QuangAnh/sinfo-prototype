package com.smtv.dashboard.mold.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.mold.api.dto.MoldRowDto;
import com.smtv.dashboard.mold.api.dto.MoldUsageHistoryDto;
import com.smtv.dashboard.mold.query.MoldQueryService;
import com.smtv.dashboard.mold.query.MoldRetiredQueryService;
import com.smtv.dashboard.mold.query.MoldRetiredUsageQueryService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Mold list ({@code /api/molds}). Reads authenticated (any role), view-only. Filters: status, ncc,
 *  search. Page/size are CLAMPED (page>=0, 1<=size<=500) so a bad query never 500s (claim precedent).
 *  Sort is fixed server-side (usage ratio desc, NULLS LAST) — client sort params are ignored. */
@RestController
@RequestMapping("/api/molds")
public class MoldController {

    private static final int MAX_SIZE = 500;

    private final MoldQueryService query;
    private final MoldRetiredQueryService retiredQuery;
    private final MoldRetiredUsageQueryService usageQuery;

    public MoldController(MoldQueryService query, MoldRetiredQueryService retiredQuery,
                          MoldRetiredUsageQueryService usageQuery) {
        this.query = query;
        this.retiredQuery = retiredQuery;
        this.usageQuery = usageQuery;
    }

    @GetMapping
    public ApiEnvelope<List<MoldRowDto>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String ncc,
            @RequestParam(required = false) String search) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_SIZE);
        Page<MoldRowDto> p = query.list(status, ncc, search, PageRequest.of(safePage, safeSize));
        return ApiEnvelope.ok(p.getContent(), PageMeta.of(p));
    }

    /** Retired/discontinued molds (archive log). Read-only, any role; same shape/clamp as the active list,
     *  no status filter (retired rows aren't bucketed). Sort fixed server-side (drawing code asc). */
    @GetMapping("/retired")
    public ApiEnvelope<List<MoldRowDto>> retired(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) String ncc,
            @RequestParam(required = false) String search) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_SIZE);
        Page<MoldRowDto> p = retiredQuery.list(ncc, search, PageRequest.of(safePage, safeSize));
        return ApiEnvelope.ok(p.getContent(), PageMeta.of(p));
    }

    /** Usage history (monthly delivered pcs + cumulative %-of-lifespan) for ONE retired mold.
     *  Read-only, any role. 404 (RESOURCE_NOT_FOUND envelope) if the id is not a retired-log row. */
    @GetMapping("/retired/{id}/usage-history")
    public ApiEnvelope<MoldUsageHistoryDto> usageHistory(@PathVariable Long id) {
        return ApiEnvelope.ok(usageQuery.history(id));
    }
}
