package com.smtv.dashboard.iqc.export;

import com.smtv.dashboard.common.export.CpkPoint;
import com.smtv.dashboard.common.export.DimensionChartData;
import com.smtv.dashboard.etl.validate.Judgment;
import com.smtv.dashboard.iqc.api.dto.CavitySampleDto;
import com.smtv.dashboard.iqc.api.dto.DimensionBlockDto;
import com.smtv.dashboard.iqc.stats.SpcStats;
import com.smtv.dashboard.iqc.stats.SpecVerdictEvaluator;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/** Pure mapper: lot-detail dimension blocks → chart-ready per-dimension export data. No Spring, no DB. */
public final class IqcLotChartDataBuilder {

    private IqcLotChartDataBuilder() {}

    /** @param cpkByDimId per-lot Cpk history keyed by {@code drawingDimId} (see
     *                    {@link IqcLotExportService}); a dimension absent from the map charts no Cpk. */
    public static List<DimensionChartData> build(List<DimensionBlockDto> blocks,
                                                 Map<Long, List<CpkPoint>> cpkByDimId) {
        return blocks.stream()
            .map(b -> toChartData(b, cpkByDimId.getOrDefault(b.drawingDimId(), List.of())))
            .filter(Objects::nonNull)
            .toList();
    }

    private static DimensionChartData toChartData(DimensionBlockDto block, List<CpkPoint> cpkHistory) {
        // Keep the sorted samples so values AND their verdicts stay index-aligned (measurement order).
        List<CavitySampleDto> sorted = block.cavities().stream()
            .filter(c -> c.value() != null)
            .sorted(Comparator.comparingInt(CavitySampleDto::cavityNo)
                .thenComparingInt(CavitySampleDto::measureSeq))
            .toList();
        if (sorted.isEmpty()) return null;
        List<Double> values = sorted.stream().map(c -> c.value().doubleValue()).toList();
        List<Judgment> verdicts = sorted.stream()
            .map(c -> SpecVerdictEvaluator.evaluate(c.value(), block.toleranceMin(), block.toleranceMax()))
            .toList();
        return new DimensionChartData(
            block.dimensionCode(),
            block.dimensionName(),
            block.toleranceRaw(),
            block.unit(),
            block.toleranceMin() == null ? null : block.toleranceMin().doubleValue(),
            block.toleranceMax() == null ? null : block.toleranceMax().doubleValue(),
            block.nominal() == null ? null : block.nominal().doubleValue(),
            values,
            verdicts,
            verdicts,                        // per-point: a segment's tint comes from its own endpoints
            SpcStats.histogram(values, 0),   // 0 → auto √n bin count (5..20)
            cpkHistory,
            true);                           // mirrors the web IQC run chart (warnMode 'point')
    }
}
