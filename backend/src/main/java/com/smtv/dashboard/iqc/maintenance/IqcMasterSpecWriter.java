package com.smtv.dashboard.iqc.maintenance;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.smtv.dashboard.auth.service.AuditService;
import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.common.exception.ConflictException;
import com.smtv.dashboard.common.exception.ResourceNotFoundException;
import com.smtv.dashboard.iqc.entity.IqcLot;
import com.smtv.dashboard.iqc.ingest.IqcDimensionSpec;
import com.smtv.dashboard.iqc.ingest.IqcMeasurementParser;
import com.smtv.dashboard.iqc.ingest.model.ParsedDimension;
import com.smtv.dashboard.iqc.ingest.model.ParsedMeasurementFile;
import com.smtv.dashboard.iqc.repository.IqcDimensionResultRepository;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.util.List;

/** Writes a master dimension spec from a lot's own workbook. A separate bean so its transaction
 *  commits before the caller starts re-ingesting the lots that depend on that master. */
@Service
public class IqcMasterSpecWriter {

    private static final Logger log = LoggerFactory.getLogger(IqcMasterSpecWriter.class);

    private final IqcLotRepository lotRepo;
    private final DrawingDimensionRepository drawingDimRepo;
    private final IqcDimensionResultRepository dimResultRepo;
    private final IqcSourceFiles sourceFiles;
    private final IqcMeasurementParser parser;
    private final AuditService audit;
    private final ObjectMapper objectMapper;

    public IqcMasterSpecWriter(IqcLotRepository lotRepo, DrawingDimensionRepository drawingDimRepo,
                               IqcDimensionResultRepository dimResultRepo, IqcSourceFiles sourceFiles,
                               IqcMeasurementParser parser, AuditService audit, ObjectMapper objectMapper) {
        this.lotRepo = lotRepo; this.drawingDimRepo = drawingDimRepo; this.dimResultRepo = dimResultRepo;
        this.sourceFiles = sourceFiles; this.parser = parser; this.audit = audit; this.objectMapper = objectMapper;
    }

    /** Overwrite master {@code dimId} from lot {@code lotId}'s workbook; return the OTHER lots graded by
     *  MASTER on it (to re-ingest after commit). Throws 409 when the file is not present, 422 when the
     *  file has no readable spec for that position. */
    @Transactional
    public List<Long> write(Long lotId, Long dimId, Long actorId) {
        IqcLot lot = lotRepo.findById(lotId).orElseThrow(() -> new ResourceNotFoundException("IqcLot", lotId));
        DrawingDimension dd = drawingDimRepo.findById(dimId)
            .orElseThrow(() -> new ResourceNotFoundException("DrawingDimension", dimId));
        // The dimension must be one this lot is graded on — codes repeat across components, so a stale id
        // would otherwise overwrite another component's master.
        if (dimResultRepo.findByIqcLotId(lotId).stream().noneMatch(r -> dimId.equals(r.getDrawingDimId()))) {
            throw new BusinessException("IQC_SYNC_DIM_NOT_IN_FILE", "error.iqc.sync_dimension_not_in_file",
                "dimension " + dimId + " is not graded on lot " + lotId);
        }
        String path = lot.getSourceFilePath();
        if (sourceFiles.status(path) != FileStatus.PRESENT) throw new ConflictException(
            "IQC_SOURCE_NOT_PRESENT", "error.iqc.source_not_present", "source file not present: " + path);

        ParsedMeasurementFile f;
        try { f = parser.parse(sourceFiles.read(path)); }
        catch (IOException e) { throw new IllegalStateException("Cannot read " + path + ": " + e.getMessage(), e); }
        ParsedDimension d = f.dimensions().stream()
            .filter(x -> dd.getDimensionCode().equals(x.code()))
            .filter(x -> IqcDimensionSpec.fileWindow(x).isPresent())
            .findFirst()
            .orElseThrow(() -> new BusinessException("IQC_SYNC_DIM_NOT_IN_FILE",
                "error.iqc.sync_dimension_not_in_file", "no readable spec for " + dd.getDimensionCode()));

        var oldMin = dd.getToleranceMin();
        var oldMax = dd.getToleranceMax();
        ObjectNode payload = objectMapper.createObjectNode();
        payload.put("fromLotId", lotId);
        payload.set("old", spec(dd));
        IqcDimensionSpec.applyFromFile(dd, d);
        // Flush before auditing: the audit commits in its own transaction, so a failed write must not
        // leave a row claiming the change happened.
        drawingDimRepo.saveAndFlush(dd);
        payload.set("new", spec(dd));
        log.info("IQC sync master dim {} [{}..{}] -> [{}..{}] by user {}",
            dimId, oldMin, oldMax, dd.getToleranceMin(), dd.getToleranceMax(), actorId);
        audit.record("DIMENSION_SYNC_FROM_FILE", actorId, "DRAWING_DIMENSION", dimId, json(payload));
        return dimResultRepo.findLotIdsGradedByMaster(dimId, lotId);
    }

    private ObjectNode spec(DrawingDimension dd) {
        ObjectNode n = objectMapper.createObjectNode();
        n.put("toleranceMin", dd.getToleranceMin());
        n.put("toleranceMax", dd.getToleranceMax());
        n.put("nominal", dd.getNominal());
        n.put("nominalRaw", dd.getNominalRaw());
        n.put("dimensionType", dd.getDimensionType());
        return n;
    }

    private String json(ObjectNode node) {
        try { return objectMapper.writeValueAsString(node); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Cannot serialize audit payload", e); }
    }
}
