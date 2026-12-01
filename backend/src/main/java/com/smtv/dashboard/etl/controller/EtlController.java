package com.smtv.dashboard.etl.controller;

import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.dto.PageMeta;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.etl.audit.EtlFileState;
import com.smtv.dashboard.etl.audit.EtlFileStateRepository;
import com.smtv.dashboard.etl.audit.EtlRunLogRepository;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.etl.controller.dto.EtlFileStateDto;
import com.smtv.dashboard.etl.controller.dto.EtlRunDetailDto;
import com.smtv.dashboard.etl.controller.dto.EtlRunDto;
import com.smtv.dashboard.etl.controller.dto.EtlSourceDto;
import com.smtv.dashboard.etl.controller.dto.RescanRequest;
import com.smtv.dashboard.etl.poll.FilePollingService;
import com.smtv.dashboard.etl.poll.PolledSourceRegistry;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;

/**
 * ETL audit + control endpoints (openapi {@code /etl/*}). Reads (files/runs/sources) are open to any
 * authenticated user; the manual rescan mutates state and requires ADMIN or QC_MANAGER.
 */
@RestController
@RequestMapping("/api/etl")
public class EtlController {

    private final EtlFileStateRepository fileStateRepo;
    private final EtlRunLogRepository runLogRepo;
    private final PolledSourceRegistry sourceRegistry;
    private final FilePollingService pollingService;

    public EtlController(EtlFileStateRepository fileStateRepo, EtlRunLogRepository runLogRepo,
                         PolledSourceRegistry sourceRegistry, FilePollingService pollingService) {
        this.fileStateRepo = fileStateRepo;
        this.runLogRepo = runLogRepo;
        this.sourceRegistry = sourceRegistry;
        this.pollingService = pollingService;
    }

    @GetMapping("/files")
    public ApiEnvelope<List<EtlFileStateDto>> listFiles() {
        List<EtlFileStateDto> files = fileStateRepo.findAll().stream()
            .map(EtlFileStateDto::from).toList();
        return ApiEnvelope.ok(files);
    }

    @PostMapping("/files/{id}/rescan")
    // Không có mã quyền riêng: rescan chỉ gọi được bằng API (không có nút trên UI), nên giữ
    // nguyên gate theo vai trò thay vì bày một dòng vô nghĩa trong ma trận phân quyền.
    @PreAuthorize("hasAnyRole('ADMIN','QC_MANAGER')")
    public ApiEnvelope<EtlFileStateDto> rescan(@PathVariable Long id,
                                               @Valid @RequestBody(required = false) RescanRequest req) {
        EtlFileState state = fileStateRepo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("EtlFileState", id));
        var source = sourceRegistry.all().stream()
            .filter(s -> s.sourceKey().equals(state.getParserType()))
            .findFirst()
            .orElseThrow(() -> new ResourceNotFoundException("PolledFileSource", state.getParserType()));
        pollingService.forceRescan(state, source);
        return ApiEnvelope.ok(EtlFileStateDto.from(fileStateRepo.findById(id).orElseThrow()));
    }

    @GetMapping("/sources")
    public ApiEnvelope<List<EtlSourceDto>> listSources() {
        return ApiEnvelope.ok(sourceRegistry.all().stream().map(EtlSourceDto::from).toList());
    }

    @GetMapping("/runs")
    public ApiEnvelope<List<EtlRunDto>> listRuns(
            @RequestParam(required = false) String filePath,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            Pageable pageable) {
        EtlRunStatus st = Enums.parse(EtlRunStatus.class, status, "status");
        Page<EtlRunDto> page = runLogRepo.search(filePath, st, from, to, pageable).map(EtlRunDto::from);
        return ApiEnvelope.ok(page.getContent(), PageMeta.of(page));
    }

    @GetMapping("/runs/{id}")
    public ApiEnvelope<EtlRunDetailDto> getRun(@PathVariable Long id) {
        return ApiEnvelope.ok(runLogRepo.findById(id).map(EtlRunDetailDto::from)
            .orElseThrow(() -> new ResourceNotFoundException("EtlRunLog", id)));
    }
}
