package com.smtv.dashboard.oqc.query;

import com.smtv.dashboard.oqc.api.dto.OqcSummaryDto;
import com.smtv.dashboard.oqc.repository.OqcArrivalRepository;
import com.smtv.dashboard.oqc.repository.OqcLotRepository;
import com.smtv.dashboard.oqc.repository.OqcSummaryCounts;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;

/**
 * Wall OQC summary.
 *  - OK/NG come from the plan's "KẾT QUẢ" column (oqc_arrivals, File 1), counted per plan row
 *    by pro_date within the month.
 *  - totalLots / PARTIAL come from measured lots (oqc_lots, File 2).
 *  - △ is a measured lot (warnCount > 0) whose plan row already reads OK/NG — a △ on a lot the
 *    factory has not signed off (KẾT QUẢ blank or CHECKING) is not counted, so the card agrees
 *    with the OK/NG/Chờ KT cards beside it.
 *  - plannedCount = whole-month plan rows; waitingCount = max(0, plan-by-pro-date
 *    [month-start .. today] − (OK + NG)).
 * okPercent/ngPercent are OK or NG / (OK + NG).
 */
@Service
public class OqcSummaryService {

    private final OqcLotRepository lotRepo;
    private final OqcArrivalRepository arrivalRepo;
    private final Clock clock;

    public OqcSummaryService(OqcLotRepository lotRepo, OqcArrivalRepository arrivalRepo, Clock clock) {
        this.lotRepo = lotRepo;
        this.arrivalRepo = arrivalRepo;
        this.clock = clock;
    }

    /**
     * Resolve a (nullable) month string to a concrete {@link YearMonth} before aggregating. The wall
     * calls with no month and must NOT show the current month's zeros while data exists in a prior
     * month — so an absent/blank request falls back to the latest measured-lot month (where the
     * visible OK/NG/gauge counts live), and only if there is none at all does it use {@code now()}.
     * Mirrors {@link com.smtv.dashboard.iqc.query.IqcSummaryService#forMonth(String)}.
     */
    @Transactional(readOnly = true)
    public OqcSummaryDto forMonth(String month) {
        return forMonth(resolveMonth(month));
    }

    private YearMonth resolveMonth(String month) {
        if (month != null && !month.isBlank()) {
            return YearMonth.parse(month);
        }
        LocalDate latest = lotRepo.findMaxInspectionDate();
        return latest == null ? YearMonth.now(clock) : YearMonth.from(latest);
    }

    @Transactional(readOnly = true)
    public OqcSummaryDto forMonth(YearMonth month) {
        LocalDate monthStart = month.atDay(1);
        LocalDate monthEnd = month.atEndOfMonth();

        // totalLots / partial are measurement-sourced (oqc_lots); warn additionally requires the
        // lot's plan row to carry a final KẾT QUẢ — see OqcLotRepository#summaryCounts.
        OqcSummaryCounts c = lotRepo.summaryCounts(monthStart, monthEnd);
        int total = c == null ? 0 : (int) c.getTotal();
        int partial = c == null ? 0 : (int) c.getPartial();
        int warn = c == null ? 0 : (int) c.getWarn();

        // OK/NG come from File 1 (oqc_arrivals) "KẾT QUẢ", per plan row, scoped by pro_date in month.
        int ok = (int) arrivalRepo.countByProDateBetweenAndKetQua(monthStart, monthEnd, "OK");
        int ng = (int) arrivalRepo.countByProDateBetweenAndKetQua(monthStart, monthEnd, "NG");

        // Cut-off "đến hiện tại": today for the current month, month-end for a past month,
        // before-month-start (empty window) for a future month.
        LocalDate today = LocalDate.now(clock);
        LocalDate upper = today.isBefore(monthEnd) ? today : monthEnd;

        // plannedCount = whole-month plan total (displayed KPI, unchanged).
        int planned = (int) arrivalRepo.countByProDateBetween(monthStart, monthEnd);

        // waitingCount = Số chờ KT = plan-by-pro-date [month-start .. today] − (OK + NG), ≥ 0.
        long plannedToDate = upper.isBefore(monthStart) ? 0
            : arrivalRepo.countByProDateBetween(monthStart, upper);
        int waiting = (int) Math.max(0, plannedToDate - (long) (ok + ng));

        int judged = ok + ng;
        double okPct = judged == 0 ? 0.0 : (ok * 100.0) / judged;
        double ngPct = judged == 0 ? 0.0 : (ng * 100.0) / judged;

        return new OqcSummaryDto(month.toString(), total, planned, waiting, ok, ng, partial, warn, okPct, ngPct);
    }
}
