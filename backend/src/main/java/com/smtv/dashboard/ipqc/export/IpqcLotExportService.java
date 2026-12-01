package com.smtv.dashboard.ipqc.export;

import com.smtv.dashboard.common.export.DimensionAppendix;
import com.smtv.dashboard.common.export.DimensionChartData;
import com.smtv.dashboard.common.export.SpcChartDataSheetWriter;
import com.smtv.dashboard.common.export.SpcChartSheetWriter;
import com.smtv.dashboard.ipqc.api.dto.IpqcLotDetailDto;
import com.smtv.dashboard.ipqc.query.IpqcQueryService;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;

/** Builds the per-lot IPQC Excel report: "Dữ liệu" (web-style table) plus, for a lot with charted
 *  dimensions, hidden chart data + native XDDF "Biểu đồ" charts. Pure orchestration; unknown ids
 *  propagate {@code ResourceNotFoundException} from {@link IpqcQueryService#detail}. */
@Service
public class IpqcLotExportService {

    public record ExportFile(String filename, byte[] bytes) {}

    private final IpqcQueryService query;
    private final IpqcLotCpkHistoryService cpkHistory;

    public IpqcLotExportService(IpqcQueryService query, IpqcLotCpkHistoryService cpkHistory) {
        this.query = query;
        this.cpkHistory = cpkHistory;
    }

    public ExportFile export(Long lotId) {
        IpqcLotDetailDto lot = query.detail(lotId);
        List<DimensionChartData> charts =
            IpqcLotChartDataBuilder.build(lot.items(), cpkHistory.forLot(lot));
        try (XSSFWorkbook wb = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            IpqcLotDataSheetWriter.write(wb, lot);
            // ASSY/TAPE lots are visual checks only, so there is nothing to plot. Both shared writers
            // create their sheet unconditionally, so calling them here would ship a blank "_chart_data"
            // and a blank "Biểu đồ" — an empty chart tab reads to the customer as a broken report.
            if (!charts.isEmpty()) {
                List<DimensionAppendix> appendices = SpcChartDataSheetWriter.write(wb, charts);
                SpcChartSheetWriter.write(wb, appendices);
            }
            wb.write(out);
            return new ExportFile(filename(lot), out.toByteArray());
        } catch (IOException e) {
            throw new UncheckedIOException("IPQC lot export failed for lot " + lotId, e);
        }
    }

    private static String filename(IpqcLotDetailDto lot) {
        String sku = lot.sku() != null ? lot.sku() : "lot-" + lot.id();
        String machine = lot.machine() != null ? lot.machine() : "IPQC";
        String date = lot.inspectionDate() != null ? lot.inspectionDate().toString() : "unknown-date";
        return "IPQC_" + machine + "_" + sku + "_" + date + ".xlsx";
    }
}
