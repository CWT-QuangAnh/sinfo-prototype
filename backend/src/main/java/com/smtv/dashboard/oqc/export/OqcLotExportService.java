package com.smtv.dashboard.oqc.export;

import com.smtv.dashboard.common.export.CpkPoint;
import com.smtv.dashboard.common.export.DimensionAppendix;
import com.smtv.dashboard.common.export.DimensionChartData;
import com.smtv.dashboard.common.export.SpcChartDataSheetWriter;
import com.smtv.dashboard.common.export.SpcChartSheetWriter;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import com.smtv.dashboard.oqc.api.dto.OqcInspectionItemDto;
import com.smtv.dashboard.oqc.api.dto.OqcLotDetailDto;
import com.smtv.dashboard.oqc.query.OqcQueryService;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Builds the customer-facing per-lot OQC Excel report: "Dữ liệu" (web-style table) + hidden chart
 *  data + native XDDF "Biểu đồ" charts. Pure orchestration; unknown ids propagate
 *  {@code ResourceNotFoundException} from {@link OqcQueryService#lotDetail}. */
@Service
public class OqcLotExportService {

    public record ExportFile(String filename, byte[] bytes) {}

    private final OqcQueryService query;
    private final DrawingDimensionRepository dimRepo;
    private final OqcLotCpkHistoryService cpkHistory;

    public OqcLotExportService(OqcQueryService query, DrawingDimensionRepository dimRepo,
                               OqcLotCpkHistoryService cpkHistory) {
        this.query = query;
        this.dimRepo = dimRepo;
        this.cpkHistory = cpkHistory;
    }

    public ExportFile export(Long lotId) {
        OqcLotDetailDto lot = query.lotDetail(lotId);
        Map<Long, DrawingDimension> dimById = resolveDimensions(lot.inspectionItems());
        List<DimensionChartData> charts =
            OqcLotChartDataBuilder.build(lot.inspectionItems(), dimById, cpkHistory(lot));
        try (XSSFWorkbook wb = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            OqcLotDataSheetWriter.write(wb, lot);
            List<DimensionAppendix> appendices = SpcChartDataSheetWriter.write(wb, charts);
            SpcChartSheetWriter.write(wb, appendices);
            wb.write(out);
            return new ExportFile(filename(lot), out.toByteArray());
        } catch (IOException e) {
            throw new UncheckedIOException("OQC lot export failed for lot " + lotId, e);
        }
    }

    private Map<Long, DrawingDimension> resolveDimensions(List<OqcInspectionItemDto> items) {
        List<Long> ids = items.stream()
            .filter(it -> "DIM".equals(it.itemType()))
            .map(OqcInspectionItemDto::drawingDimId)
            .filter(Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) return Map.of();
        return dimRepo.findAllById(ids).stream()
            .collect(Collectors.toMap(DrawingDimension::getId, Function.identity()));
    }

    /** Capability history for EVERY charted item at once, ending at the exported lot, so the chart
     *  reads "from this lot backwards" and never shows lots inspected after the one on the report.
     *  One batched call — a per-item one would be an N+1 over the lot history. */
    private Map<Long, List<CpkPoint>> cpkHistory(OqcLotDetailDto lot) {
        List<Long> dimIds = lot.inspectionItems().stream()
            .map(OqcInspectionItemDto::drawingDimId)
            .filter(Objects::nonNull).distinct().toList();
        return cpkHistory.forLot(lot.componentId(), lot.inspectionDate(), dimIds);
    }

    private static String filename(OqcLotDetailDto lot) {
        String code = lot.componentCode() != null ? lot.componentCode()
            : lot.lotNo() != null ? lot.lotNo() : "lot-" + lot.id();
        String date = lot.inspectionDate() != null ? lot.inspectionDate().toString() : "unknown-date";
        return "OQC_" + code + "_" + date + ".xlsx";
    }
}
