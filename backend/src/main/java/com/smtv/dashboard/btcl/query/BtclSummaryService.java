package com.smtv.dashboard.btcl.query;

import com.smtv.dashboard.btcl.api.dto.BtclSummaryDto;
import com.smtv.dashboard.btcl.repository.BtclCategoryTypeCount;
import com.smtv.dashboard.btcl.repository.BtclIncidentRepository;
import com.smtv.dashboard.oqc.repository.OqcArrivalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

@Service
public class BtclSummaryService {
    /** Fixed display order; the 0.5% gauge target is BTCL-specific. */
    private static final List<String> CATEGORIES = List.of("LINH_KIEN", "THIET_KE", "SAN_XUAT");

    private final BtclIncidentRepository repo;
    private final OqcArrivalRepository oqcArrivalRepo;
    private final Clock clock;

    public BtclSummaryService(BtclIncidentRepository repo, OqcArrivalRepository oqcArrivalRepo, Clock clock) {
        this.repo = repo;
        this.oqcArrivalRepo = oqcArrivalRepo;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public BtclSummaryDto summary() {
        // Wall tile mirrors its "Tháng MM/YYYY" badge: EVERY figure (category counts, totals, gauge)
        // is scoped to the current calendar month. If this month has no incidents yet the tile shows
        // zeros until ETL ingests them — product decision 2026-06-22 (strict current month, BTCL only).
        YearMonth ym = YearMonth.now(clock);
        LocalDate from = ym.atDay(1), to = ym.atEndOfMonth();

        List<BtclCategoryTypeCount> counts = repo.countByCategoryAndTypeInMonth(from, to);

        List<BtclSummaryDto.CategoryRow> rows = CATEGORIES.stream()
            .map(cat -> new BtclSummaryDto.CategoryRow(cat,
                count(counts, cat, "BTCL"), count(counts, cat, "TTCL")))
            .toList();

        int totalBtcl = rows.stream().mapToInt(BtclSummaryDto.CategoryRow::btcl).sum();
        int totalTtcl = rows.stream().mapToInt(BtclSummaryDto.CategoryRow::ttcl).sum();

        double ratio = computeRatio(totalBtcl, from, to);
        return new BtclSummaryDto(ratio, rows, new BtclSummaryDto.Total(totalBtcl, totalTtcl));
    }

    /** Wall gauge: BTCL incidents this month ÷ this month's OQC (OK+NG) × 100. The numerator is the SAME
     *  {@code totalBtcl} the table shows (only rows with a valid LOẠI LỖI category — an unmapped/blank
     *  one is a data-entry error, excluded from both so the gauge and the tile total always agree). The
     *  denominator is the SAME OK+NG shown on the OQC wall tile — the plan's "KẾT QUẢ" (oqc_arrivals,
     *  File 1) counted per plan row by pro_date in the month (see OqcSummaryService). */
    private double computeRatio(int numerator, LocalDate from, LocalDate to) {
        if (numerator == 0) return 0.0; // no BTCL this month → skip the OQC query entirely
        long ok = oqcArrivalRepo.countByProDateBetweenAndKetQua(from, to, "OK");
        long ng = oqcArrivalRepo.countByProDateBetweenAndKetQua(from, to, "NG");
        long denominator = ok + ng;
        return denominator == 0 ? 0.0 : (numerator * 100.0) / denominator;
    }

    private static int count(List<BtclCategoryTypeCount> counts, String category, String type) {
        return (int) counts.stream()
            .filter(c -> category.equals(c.getCategory()) && type.equals(c.getType()))
            .mapToLong(BtclCategoryTypeCount::getCnt).sum();
    }
}
