package com.smtv.dashboard.iqc.query;

import com.smtv.dashboard.iqc.api.dto.IqcSummaryDto;
import com.smtv.dashboard.iqc.repository.IqcArrivalDayCounts;
import com.smtv.dashboard.iqc.repository.IqcArrivalRepository;
import com.smtv.dashboard.iqc.repository.IqcArrivalSummaryCounts;
import com.smtv.dashboard.iqc.repository.IqcLotRepository;
import com.smtv.dashboard.iqc.repository.IqcSummaryCounts;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

@Service
public class IqcSummaryService {

    private final IqcLotRepository lotRepo;
    private final IqcArrivalRepository arrivalRepo;
    private final Clock clock;

    public IqcSummaryService(IqcLotRepository lotRepo, IqcArrivalRepository arrivalRepo, Clock clock) {
        this.lotRepo = lotRepo;
        this.arrivalRepo = arrivalRepo;
        this.clock = clock;
    }

    /**
     * Resolve a (nullable) month string to a concrete {@link YearMonth} before aggregating. The wall
     * calls with no month and must NOT show the current month's zeros while data exists in a prior
     * month — so an absent/blank request falls back to the latest arrival month with data (mirrors
     * IPQC's resolveMonth), and only if there is none at all does it use {@code now()}.
     */
    @Transactional(readOnly = true)
    public IqcSummaryDto forMonth(String month) {
        return forMonth(resolveMonth(month));
    }

    private YearMonth resolveMonth(String month) {
        if (month != null && !month.isBlank()) {
            return YearMonth.parse(month);
        }
        List<String> months = arrivalRepo.findDistinctMonths();
        return months.isEmpty() ? YearMonth.now() : YearMonth.parse(months.get(0));
    }

    @Transactional(readOnly = true)
    public IqcSummaryDto forMonth(YearMonth month) {
        // `planned` ("Kế hoạch") comes from the arrival schedule (iqc_arrivals) — it is the one
        // number that exists before anything is measured. ok/ng/warn/partial are all measured-lot
        // counts, in the SAME buckets as IqcLotRepository.search: the /iqc KPI cards head the "Danh sách đo"
        // list and drill into it via ?ckResult=, so a card's number must equal the row count its click
        // produces. Sourcing ok/ng from the arrival "Chất lượng" column instead made the NG card read 0
        // while NG rows sat in the list right below it. The WALL tile has no such list under it, so it
        // gets the arrival-sourced arrival* fields instead (see the return below).
        String key = month.toString(); // "2026-05"
        IqcArrivalSummaryCounts a = arrivalRepo.summaryForMonth(key);
        int planned = a == null ? 0 : (int) a.getPlanned();

        IqcSummaryCounts m = lotRepo.summaryCounts(month.atDay(1), month.atEndOfMonth());
        int ok = m == null ? 0 : (int) m.getOk();
        int ng = m == null ? 0 : (int) m.getNg();
        int warn = m == null ? 0 : (int) m.getWarn();
        int partial = m == null ? 0 : (int) m.getPartial();

        // Pass-rate over *inspected* units only — units still waiting to be inspected must not drag
        // the gauge down, so the denominator is ok + ng, not planned.
        int inspected = ok + ng;
        double pct = inspected == 0 ? 0.0 : (ok * 100.0) / inspected;

        // Wall tile, arrival-sourced, over the plan-to-date population: units whose required_date
        // ("Ngày yêu cầu nhận kết quả đo") falls in [month start, min(today, month-end)], summed per day
        // exactly as Block-06 ("Số lô đo theo kế hoạch") does — so the tile's KẾ HOẠCH numerator
        // (OK + NG + Chờ KT) IS that block's Σplan to date. ok = done − ng keeps a unit carrying both an
        // OK and an NG line from being counted twice; Chờ KT = plan − done is every unit still without a
        // verdict — not yet inspected AND "Đang Ktra" alike. △ alone stays measured-lot (warnCount).
        LocalDate today = LocalDate.now(clock);
        LocalDate end = month.atEndOfMonth();
        LocalDate upper = today.isBefore(end) ? today : end;
        long planToDate = 0, done = 0, arrivalNgL = 0;
        if (!upper.isBefore(month.atDay(1))) {
            for (IqcArrivalDayCounts d : arrivalRepo.countsByRequiredDate(month.atDay(1), upper)) {
                planToDate += d.getPlanned();
                done += d.getDone();
                arrivalNgL += d.getNg();
            }
        }
        // KẾ HOẠCH numerator on the wall: lots actually received to date ("Ngày thực tế nhận"),
        // deliberately NOT ok + ng + waiting — those stay on the required_date population above.
        int received = upper.isBefore(month.atDay(1)) ? 0
            : (int) arrivalRepo.countReceived(key, month.atDay(1), upper);
        int arrivalNg = (int) arrivalNgL;
        int arrivalOk = (int) (done - arrivalNgL);
        int waiting = (int) (planToDate - done);
        double arrivalPct = done == 0 ? 0.0 : (arrivalOk * 100.0) / done;

        return new IqcSummaryDto(key, planned, waiting, ok, ng, partial, warn, pct,
            arrivalOk, arrivalNg, arrivalPct, received);
    }
}
