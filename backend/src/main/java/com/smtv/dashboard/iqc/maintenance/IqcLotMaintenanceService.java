package com.smtv.dashboard.iqc.maintenance;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.smtv.dashboard.attachment.entity.OwnerType;
import com.smtv.dashboard.attachment.repository.RecordAttachmentRepository;
import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.ConflictException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.etl.audit.EtlFileStateRepository;
import com.smtv.dashboard.etl.audit.EtlRunStatus;
import com.smtv.dashboard.iqc.ingest.IqcIngestionService;
import com.smtv.dashboard.iqc.entity.IqcDimensionResult;
import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.maintenance.dto.LotRefDto;
import com.smtv.dashboard.iqc.maintenance.dto.PruneResultDto;
import com.smtv.dashboard.iqc.maintenance.dto.ReingestResultDto;
import com.smtv.dashboard.iqc.maintenance.dto.SourceCheckDto;
import com.smtv.dashboard.iqc.maintenance.dto.SyncFailureDto;
import com.smtv.dashboard.iqc.maintenance.dto.SyncResultDto;
import com.smtv.dashboard.iqc.maintenance.dto.ToleranceMismatchDto;
import com.smtv.dashboard.iqc.repository.IqcDimensionResultRepository;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import com.smtv.dashboard.mold.cav.CavMissingNoteRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.HashSet;
import java.util.Set;

/** Maintenance operations on an IQC lot's source workbook: check, re-ingest and prune. */
@Service
public class IqcLotMaintenanceService {

    private final IqcLotRepository lotRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final DrawingDimensionRepository drawingDimRepo;
    private final IqcSourceFiles sourceFiles;
    private final IqcIngestionService ingestion;
    private final EtlFileStateRepository fileStateRepo;
    private final AuditService audit;
    private final IqcMasterSpecWriter masterSpecWriter;
    private final RecordAttachmentRepository attachmentRepo;
    private final CavMissingNoteRepository cavNoteRepo;
    private final ObjectMapper objectMapper;

    public IqcLotMaintenanceService(IqcLotRepository lotRepo, IqcDimensionResultRepository dimResultRepo,
                                    DrawingDimensionRepository drawingDimRepo, IqcSourceFiles sourceFiles,
                                    IqcIngestionService ingestion, EtlFileStateRepository fileStateRepo,
                                    AuditService audit, IqcMasterSpecWriter masterSpecWriter,
                                    RecordAttachmentRepository attachmentRepo, CavMissingNoteRepository cavNoteRepo,
                                    ObjectMapper objectMapper) {
        this.lotRepo = lotRepo; this.dimResultRepo = dimResultRepo;
        this.drawingDimRepo = drawingDimRepo; this.sourceFiles = sourceFiles;
        this.ingestion = ingestion; this.fileStateRepo = fileStateRepo; this.audit = audit;
        this.masterSpecWriter = masterSpecWriter; this.attachmentRepo = attachmentRepo;
        this.cavNoteRepo = cavNoteRepo; this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public SourceCheckDto check(Long lotId) {
        IqcLot lot = lotRepo.findById(lotId).orElseThrow(() -> new ResourceNotFoundException("IqcLot", lotId));
        String path = lot.getSourceFilePath();
        List<LotRefDto> inFile = path == null
            ? List.of(new LotRefDto(lot.getId(), lot.getReportNo()))
            : lotRepo.findBySourceFilePathOrderByIdAsc(path).stream()
                .map(l -> new LotRefDto(l.getId(), l.getReportNo())).toList();

        List<IqcDimensionResult> results = dimResultRepo.findByIqcLotId(lotId);
        Map<Long, DrawingDimension> masters = new HashMap<>();
        drawingDimRepo.findAllById(results.stream().map(IqcDimensionResult::getDrawingDimId).toList())
            .forEach(d -> masters.put(d.getId(), d));

        List<ToleranceMismatchDto> mismatches = results.stream()
            .filter(r -> masters.containsKey(r.getDrawingDimId()))
            .filter(r -> ToleranceMismatchFinder.isMismatch(r, masters.get(r.getDrawingDimId())))
            .map(r -> {
                DrawingDimension m = masters.get(r.getDrawingDimId());
                long affected = dimResultRepo.findLotIdsGradedByMaster(m.getId(), lotId).size();
                return new ToleranceMismatchDto(m.getId(), m.getDimensionCode(),
                    r.getToleranceMin(), r.getToleranceMax(), m.getToleranceMin(), m.getToleranceMax(), affected);
            })
            .sorted(Comparator.comparing(ToleranceMismatchDto::dimensionCode))
            .toList();

        long attachments = attachmentRepo.countByOwnerTypeAndOwnerIdIn(OwnerType.IQC,
            inFile.stream().map(LotRefDto::id).toList());
        return new SourceCheckDto(path, sourceFiles.status(path), inFile, mismatches, attachments);
    }

    private IqcLot lot(Long id) {
        return lotRepo.findById(id).orElseThrow(() -> new ResourceNotFoundException("IqcLot", id));
    }

    private void requirePresent(String path) {
        if (sourceFiles.status(path) != FileStatus.PRESENT) {
            throw new ConflictException("IQC_SOURCE_NOT_PRESENT", "error.iqc.source_not_present",
                "source file not present: " + path);
        }
    }

    /** Re-ingest one path; empty on success, else the failure message (callers decide whether to throw). */
    private Optional<String> reingestPath(String path, Long actorId) {
        try {
            var res = ingestion.ingestMeasurementFile(sourceFiles.read(path), path, "MANUAL", actorId);
            return res.status() == EtlRunStatus.FAILED ? Optional.of("ingest failed — see ETL run log")
                                                       : Optional.empty();
        } catch (IOException e) {
            return Optional.of(e.getMessage());
        }
    }

    // Deliberately not @Transactional: ingestMeasurementFile records its own run log and must commit on its own.
    public ReingestResultDto reingest(Long lotId, Long actorId) {
        IqcLot lot = lot(lotId);
        String path = lot.getSourceFilePath();
        requirePresent(path);
        String reportNo = lot.getReportNo();
        reingestPath(path, actorId).ifPresent(msg -> { throw new IllegalStateException("Reingest failed: " + msg); });
        ObjectNode payload = objectMapper.createObjectNode().put("path", path);
        audit.record("IQC_LOT_REINGEST", actorId, "IQC_LOT", lotId, json(payload));
        // The upserter may re-key the lot (e.g. edited Ngày KT); find it again by file + report no.
        List<IqcLot> after = lotRepo.findBySourceFilePathOrderByIdAsc(path);
        Long id = after.stream().filter(l -> Objects.equals(l.getReportNo(), reportNo)).map(IqcLot::getId)
            .findFirst().orElse(after.isEmpty() ? lotId : after.get(0).getId());
        return new ReingestResultDto(id);
    }

    @Transactional
    public PruneResultDto prune(Long lotId, Long actorId) {
        String path = lot(lotId).getSourceFilePath();
        // No recorded path: there is no file whose absence could be proven, so nothing may be deleted.
        if (path == null) throw new ConflictException("IQC_SOURCE_NOT_PRESENT", "error.iqc.source_not_present",
            "lot " + lotId + " has no source file");
        FileStatus st = sourceFiles.status(path);
        if (st == FileStatus.PRESENT) throw new ConflictException("IQC_SOURCE_STILL_PRESENT",
            "error.iqc.source_still_present", "source file still present: " + path);
        if (st == FileStatus.UNREACHABLE) throw new ConflictException("IQC_SOURCE_UNREACHABLE",
            "error.iqc.source_unreachable", "source root unreachable");
        List<IqcLot> lots = lotRepo.findBySourceFilePathOrderByIdAsc(path);
        List<Long> ids = lots.stream().map(IqcLot::getId).toList();
        // Attachments (Đối sách uploads) are user work with files on disk, keyed by lot id without a FK:
        // deleting the lots would orphan them, so the user must remove them first.
        if (attachmentRepo.countByOwnerTypeAndOwnerIdIn(OwnerType.IQC, ids) > 0) throw new ConflictException(
            "IQC_SOURCE_HAS_ATTACHMENTS", "error.iqc.source_has_attachments", "lots of " + path + " have attachments");
        cavNoteRepo.deleteAllByIdInBatch(ids);    // keyed by lot id, no FK; frozen CAV-missing events stay
        lotRepo.deleteAllInBatch(lots);           // measurements / dim results / defects: ON DELETE CASCADE
        fileStateRepo.findByFilePath(path).ifPresent(fileStateRepo::delete);
        ObjectNode payload = objectMapper.createObjectNode().put("path", path);
        var lotsJson = payload.putArray("lots");
        lots.forEach(l -> lotsJson.addObject().put("id", l.getId()).put("reportNo", l.getReportNo()));
        audit.record("IQC_LOT_PRUNE", actorId, "IQC_LOT_SOURCE", lotId, json(payload));
        return new PruneResultDto(lots.size());
    }

    private String json(ObjectNode node) {
        try { return objectMapper.writeValueAsString(node); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Cannot serialize audit payload", e); }
    }

    /** Overwrite the master tolerance from this lot's file, then re-ingest the other lots graded by it.
     *  Deliberately not @Transactional: the master fix commits first, and one unreadable file must neither
     *  undo it nor stop the remaining lots. */
    public SyncResultDto syncMaster(Long lotId, Long dimId, Long actorId) {
        List<Long> toReingest = masterSpecWriter.write(lotId, dimId, actorId);
        int ok = 0;
        List<SyncFailureDto> failed = new ArrayList<>();
        Set<String> done = new HashSet<>(); // several lots may share one file: re-ingest it once
        for (IqcLot l : lotRepo.findAllById(toReingest)) {
            String path = l.getSourceFilePath();
            Optional<String> err = path == null ? Optional.of("lot has no source file")
                : done.contains(path) ? Optional.<String>empty()
                : reingestPath(path, actorId);
            if (err.isPresent()) failed.add(new SyncFailureDto(l.getId(), l.getReportNo(), err.get()));
            else { ok++; if (path != null) done.add(path); }
        }
        return new SyncResultDto(ok, failed);
    }
}
