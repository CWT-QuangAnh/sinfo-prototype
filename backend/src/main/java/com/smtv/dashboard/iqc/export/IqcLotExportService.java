package com.smtv.dashboard.iqc.export;

import com.smtv.dashboard.common.export.CpkPoint;
import com.smtv.dashboard.common.export.DimensionAppendix;
import com.smtv.dashboard.common.export.DimensionChartData;
import com.smtv.dashboard.common.export.SpcChartDataSheetWriter;
import com.smtv.dashboard.common.export.SpcChartSheetWriter;
import com.smtv.dashboard.iqc.api.dto.DimensionBlockDto;
import com.smtv.dashboard.iqc.api.dto.IqcLotDetailDto;
import com.smtv.dashboard.iqc.query.IqcQueryService;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/** Builds the customer-facing per-lot Excel report (see spec 2026-07-18): data sheet + native
 *  XDDF chart sheet. Pure orchestration — data comes from the existing read layer; unknown ids
 *  propagate {@code ResourceNotFoundException} from {@link IqcQueryService#lotDetail}. */
@Service
public class IqcLotExportService {

    public record ExportFile(String filename, byte[] bytes) {}

    private final IqcQueryService query;
    private final IqcLotCpkHistoryService cpkHistory;

    public IqcLotExportService(IqcQueryService query, IqcLotCpkHistoryService cpkHistory) {
        this.query = query;
        this.cpkHistory = cpkHistory;
    }

    public ExportFile export(Long lotId) {
        IqcLotDetailDto lot = query.lotDetail(lotId);
        List<DimensionChartData> charts =
            IqcLotChartDataBuilder.build(lot.measurementsByDimension(), cpkHistory(lot));
        try (XSSFWorkbook wb = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            IqcLotDataSheetWriter.write(wb, lot);
            List<DimensionAppendix> appendices = SpcChartDataSheetWriter.write(wb, charts);
            SpcChartSheetWriter.write(wb, appendices);
            wb.write(out);
            return new ExportFile(filename(lot), out.toByteArray());
        } catch (IOException e) {
            throw new UncheckedIOException("IQC lot export failed for lot " + lotId, e);
        }
    }

    /** Capability history for EVERY charted dimension at once, ending at the exported lot, so the
     *  chart reads "from this lot backwards" and never shows lots inspected after the one on the
     *  report. One batched call — a per-dimension one would be an N+1 over the lot history. */
    private Map<Long, List<CpkPoint>> cpkHistory(IqcLotDetailDto lot) {
        List<Long> dimIds = lot.measurementsByDimension().stream()
            .map(DimensionBlockDto::drawingDimId)
            .filter(Objects::nonNull).distinct().toList();
        return cpkHistory.forLot(lot.componentId(), lot.inspectionDate(), dimIds);
    }

    private static String filename(IqcLotDetailDto lot) {
        String code = lot.componentCode() != null ? lot.componentCode()
            : lot.reportNo() != null ? lot.reportNo() : "lot-" + lot.id();
        String date = lot.inspectionDate() != null ? lot.inspectionDate().toString() : "unknown-date";
        return "IQC_" + code + "_" + date + ".xlsx";
    }
}
