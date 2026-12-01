package com.smtv.dashboard.ipqc.api;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.ipqc.api.dto.IpqcLotDetailDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcLotSummaryDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcMachineSummaryDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcSkuDto;
import com.smtv.dashboard.ipqc.entity.IpqcResultFilter;
import com.smtv.dashboard.ipqc.export.IpqcLotExportService;
import com.smtv.dashboard.ipqc.query.IpqcQueryService;
import com.smtv.dashboard.ipqc.query.IpqcSpcResponse;
import com.smtv.dashboard.ipqc.query.IpqcSpcService;
import com.smtv.dashboard.ipqc.query.IpqcSummaryService;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;

/** IPQC lots read API ({@code /api/ipqc/lots}). Reads are authenticated (any role). */
@RestController
@RequestMapping("/api/ipqc")
public class IpqcController {

    private final IpqcQueryService query;
    private final IpqcSpcService spc;
    private final IpqcSummaryService summary;
    private final IpqcLotExportService exportService;

    public IpqcController(IpqcQueryService query, IpqcSpcService spc, IpqcSummaryService summary,
                          IpqcLotExportService exportService) {
        this.query = query;
        this.spc = spc;
        this.summary = summary;
        this.exportService = exportService;
    }

    @GetMapping("/lots")
    public ApiEnvelope<List<IpqcLotSummaryDto>> list(
            @RequestParam(required = false) String machine,
            @RequestParam(required = false) String sku,
            @RequestParam(required = false) String model,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String result,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        // The user-facing "Đánh giá" contract is lowercase (result=ok|ng|warn); normalise to the enum's
        // upper-case names and parse via Enums.parse so an invalid value yields a 400, not a 500.
        String resultNormalized = (result == null || result.isBlank())
                ? null : result.toUpperCase(Locale.ROOT);
        IpqcResultFilter resultFilter = Enums.parse(IpqcResultFilter.class, resultNormalized, "result");
        Page<IpqcLotSummaryDto> p = query.list(machine, sku, model, from, to, resultFilter,
                PageRequest.of(page, Math.min(size, 200)));
        return ApiEnvelope.ok(p.getContent(), PageMeta.of(p));
    }

    @GetMapping("/lots/{id}")
    public ApiEnvelope<IpqcLotDetailDto> detail(@PathVariable Long id) {
        return ApiEnvelope.ok(query.detail(id));
    }

    /** Per-lot Excel report. Raw bytes, NOT an ApiEnvelope — same documented exception to the
     *  envelope rule as IqcController.exportLot / OqcController.exportLot / AttachmentController. */
    @GetMapping("/lots/{id}/export")
    public ResponseEntity<Resource> exportLot(@PathVariable Long id) {
        IpqcLotExportService.ExportFile f = exportService.export(id);
        String encoded = URLEncoder.encode(f.filename(), StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION,
                "attachment; filename=\"" + f.filename() + "\"; filename*=UTF-8''" + encoded)
            .contentType(MediaType.parseMediaType(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
            .body(new ByteArrayResource(f.bytes()));
    }

    /**
     * The four KPI cards above the lots table: Kế hoạch / OK / NG / Sát NG for one machine tab in
     * one month. Deliberately ignores the screen's other filters (mã bản vẽ, đánh giá) — the cards
     * are the buckets you click INTO, so they must not shrink to the selection they produce.
     */
    @GetMapping("/summary")
    public ApiEnvelope<IpqcMachineSummaryDto> machineSummary(
            @RequestParam String machine,
            @RequestParam String month) {
        return ApiEnvelope.ok(summary.forMachine(machine, month));
    }

    /** Distinct drawing codes (+ model) for a machine — feeds the "Mã bản vẽ" filter dropdown. */
    @GetMapping("/skus")
    public ApiEnvelope<List<IpqcSkuDto>> skus(@RequestParam String machine) {
        return ApiEnvelope.ok(query.skus(machine));
    }

    @GetMapping("/lots/{id}/items/{itemId}/spc")
    public ApiEnvelope<IpqcSpcResponse> spc(
            @PathVariable Long id, @PathVariable Long itemId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "9") int bins) {
        return ApiEnvelope.ok(spc.spcWithTrend(id, itemId, from, to, bins));
    }
}
