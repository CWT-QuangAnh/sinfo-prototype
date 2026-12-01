package com.smtv.dashboard.plan;

import com.smtv.dashboard.iqc.entity.IqcArrival;
import com.smtv.dashboard.iqc.repository.IqcArrivalRepository;
import com.smtv.dashboard.iqc.repository.IqcDayCount;
import com.smtv.dashboard.master.oqcproduct.entity.OqcProduct;
import com.smtv.dashboard.master.oqcproduct.entity.OqcProductStatus;
import com.smtv.dashboard.master.oqcproduct.repository.OqcProductRepository;
import com.smtv.dashboard.oqc.query.OqcMasterCodeResolver;
import com.smtv.dashboard.oqc.repository.OqcArrivalRepository;
import com.smtv.dashboard.oqc.repository.OqcDayCount;
import com.smtv.dashboard.plan.dto.PlanDayDto;
import com.smtv.dashboard.plan.dto.PlanDayLotDto;
import com.smtv.dashboard.plan.dto.PlanDayLotsDto;
import com.smtv.dashboard.plan.dto.PlanProgressDto;
import com.smtv.dashboard.plan.entity.PlanDayNote;
import com.smtv.dashboard.plan.repository.PlanDayNoteRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/**
 * Block-06 ("Số lô đo theo kế hoạch") per-day plan-vs-done series, IQC and OQC side by side.
 * IQC plan = iqc_arrivals grouped by required_date ("Ngày yêu cầu nhận kết quả đo");
 * IQC done = iqc_arrivals with a result ("Chất lượng" = OK or NG) grouped by the same required_date
 *   (the measured subset of plan).
 * OQC plan = oqc_arrivals grouped by Pro.date;
 * OQC done = oqc_arrivals with a result ("KẾT QUẢ" = OK or NG) grouped by the same Pro.date
 *   (the measured subset of plan).
 * A day is "OK" only when BOTH verticals meet plan (done >= plan).
 *
 * <p>Two windows, by request shape:
 * <ul>
 *   <li><b>Explicit month</b> (detail screen): one row per calendar day from month-start through
 *       min(today, month-end), newest-first; a future month → empty.</li>
 *   <li><b>Blank month</b> (the Wall tile): a rolling window of the {@link #WALL_RECENT_DAYS} most
 *       recent calendar days ending <em>today</em>, newest-first, crossing month boundaries — so the
 *       Wall always shows the latest days relative to today rather than a past measured month.</li>
 * </ul>
 */
@Service
public class PlanProgressService {

    /** Blank-month (Wall) rolling window: the most recent calendar days ending today. The Wall tile
     *  renders the leading 5; the extra headroom keeps it full without coupling to the tile's slice. */
    private static final int WALL_RECENT_DAYS = 7;

    private final OqcArrivalRepository oqcArrivalRepo;
    private final IqcArrivalRepository iqcArrivalRepo;
    private final PlanDayNoteRepository noteRepo;
    private final OqcProductRepository oqcProductRepo;
    private final OqcMasterCodeResolver codes;
    private final Clock clock;

    public PlanProgressService(OqcArrivalRepository oqcArrivalRepo,
                               IqcArrivalRepository iqcArrivalRepo,
                               PlanDayNoteRepository noteRepo,
                               OqcProductRepository oqcProductRepo,
                               OqcMasterCodeResolver codes,
                               Clock clock) {
        this.oqcArrivalRepo = oqcArrivalRepo;
        this.iqcArrivalRepo = iqcArrivalRepo;
        this.noteRepo = noteRepo;
        this.oqcProductRepo = oqcProductRepo;
        this.codes = codes;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PlanProgressDto forMonth(String month) {
        LocalDate today = LocalDate.now(clock);
        LocalDate start;
        LocalDate upper;
        if (month == null || month.isBlank()) {
            // Wall: rolling window of the most recent days ending today (crosses month boundaries).
            upper = today;
            start = today.minusDays(WALL_RECENT_DAYS - 1L);
        } else {
            YearMonth ym = YearMonth.parse(month);
            start = ym.atDay(1);
            LocalDate end = ym.atEndOfMonth();
            upper = today.isBefore(end) ? today : end;
            if (upper.isBefore(start)) {
                return new PlanProgressDto(List.of());
            }
        }

        Map<LocalDate, Long> oqcPlan = toMap(oqcArrivalRepo.countByProDateGrouped(start, upper),
            OqcDayCount::getDay, OqcDayCount::getCount);
        Map<LocalDate, Long> oqcDone = toMap(oqcArrivalRepo.countDoneByProDateGrouped(start, upper),
            OqcDayCount::getDay, OqcDayCount::getCount);
        Map<LocalDate, Long> iqcPlan = toMap(iqcArrivalRepo.countByRequiredDateGrouped(start, upper),
            IqcDayCount::getDay, IqcDayCount::getCount);
        Map<LocalDate, Long> iqcDone = toMap(iqcArrivalRepo.countDoneByRequiredDateGrouped(start, upper),
            IqcDayCount::getDay, IqcDayCount::getCount);
        Map<LocalDate, Long> oqcInProgress = toMap(oqcArrivalRepo.countInProgressByProDateGrouped(start, upper),
            OqcDayCount::getDay, OqcDayCount::getCount);
        Map<LocalDate, Long> iqcInProgress = toMap(iqcArrivalRepo.countInProgressByRequiredDateGrouped(start, upper),
            IqcDayCount::getDay, IqcDayCount::getCount);

        // Ghi chú của ngày, tách theo vertical: một query cho cả cửa sổ, không phải một query mỗi ngày.
        Map<LocalDate, String> iqcNotes = new HashMap<>();
        Map<LocalDate, String> oqcNotes = new HashMap<>();
        for (PlanDayNote n : noteRepo.findByDayBetween(start, upper)) {
            (n.getVertical() == PlanVertical.IQC ? iqcNotes : oqcNotes).put(n.getDay(), n.getNote());
        }

        List<PlanDayDto> days = new ArrayList<>();
        for (LocalDate d = upper; !d.isBefore(start); d = d.minusDays(1)) { // newest-first
            int ip = iqcPlan.getOrDefault(d, 0L).intValue();
            int idn = iqcDone.getOrDefault(d, 0L).intValue();
            int op = oqcPlan.getOrDefault(d, 0L).intValue();
            int od = oqcDone.getOrDefault(d, 0L).intValue();
            int iip = iqcInProgress.getOrDefault(d, 0L).intValue();
            int oip = oqcInProgress.getOrDefault(d, 0L).intValue();
            // A day with nothing planned on either vertical is neither "met" nor "behind" — tag it
            // neutral ("NONE"/gray) so the tile doesn't falsely read as ĐẠT for an idle day.
            boolean noPlan = ip == 0 && op == 0;
            boolean met = idn >= ip && od >= op;
            String tone = noPlan ? "gray" : (met ? "green" : "yellow");
            String text = noPlan ? "NONE" : (met ? "OK" : "LATE");
            days.add(new PlanDayDto(d.toString(), ip, idn, iip, op, od, oip, tone, text,
                iqcNotes.getOrDefault(d, ""), oqcNotes.getOrDefault(d, "")));
        }
        return new PlanProgressDto(days);
    }

    /**
     * The lô list behind one day cell of the Block-06 table — the drill-down for "Plan 10 / Done 9":
     * which ten, and which one is missing. It reads the SAME rows, day column and dedup identity the
     * day's counts were built from, so the list length always equals that day's Plan number.
     */
    @Transactional(readOnly = true)
    public PlanDayLotsDto lotsForDay(LocalDate date, PlanVertical vertical) {
        List<PlanDayLotDto> lots = vertical == PlanVertical.IQC ? iqcLots(date) : oqcLots(date);
        return new PlanDayLotsDto(date.toString(), vertical.name(), lots);
    }

    /** Collapsed by dedup_key, mirroring COUNT(DISTINCT dedup_key) in the plan/done queries — two
     *  workbook lines for the same unit count once, so they must list once. */
    private List<PlanDayLotDto> iqcLots(LocalDate date) {
        Map<String, PlanDayLotDto> byUnit = new LinkedHashMap<>(); // stt order preserved
        for (IqcArrival a : iqcArrivalRepo.findByRequiredDateOrderBySttAsc(date)) {
            byUnit.putIfAbsent(a.getDedupKey(), new PlanDayLotDto(
                a.getDrawingCode(),
                null, // IQC lines carry a single code
                a.getDescription(),
                a.getSupplierName(),
                a.getIdNo(),
                a.getQtyActual() != null ? a.getQtyActual() : a.getQtyPlan(),
                statusToken(a.getQuality())));
        }
        return List.copyOf(byUnit.values());
    }

    private List<PlanDayLotDto> oqcLots(LocalDate date) {
        // KH is blank on nearly every plan row, so it falls back to the oqc_products registry — the
        // same registry that gates ingest, matched on Mã hàng with the shared code normalization.
        // Built once per day (≤ a few dozen rows) instead of a lookup per row.
        Map<String, String> customerByCode = registryCustomerCodes();
        return oqcArrivalRepo.findByProDateOrderByIdAsc(date).stream()
            .map(a -> new PlanDayLotDto(
                a.getDrawingNo(),
                a.getModel(),          // second code of the same item — shares the code column
                a.getCustomerPartNo(),
                blankToNull(a.getCustomerCode()) != null
                    ? a.getCustomerCode()                            // the row's own KH wins
                    : customerByCode.get(normCode(a.getDrawingNo())),
                a.getLineCode(),
                a.getProQty() != null ? a.getProQty().intValue() : null,
                statusToken(a.getKetQua())))
            .toList();
    }

    /** normalized Mã hàng → customer CODE, over the ACTIVE registry. Rows whose customer no longer
     *  resolves are simply absent, so an unregistered/dangling Mã hàng leaves KH empty rather than
     *  borrowing another product's customer. */
    private Map<String, String> registryCustomerCodes() {
        Map<String, String> byCode = new HashMap<>();
        for (OqcProduct p : oqcProductRepo.findByStatus(OqcProductStatus.ACTIVE)) {
            String code = normCode(p.getComponentCode());
            String customer = codes.customerCode(p.getCustomerId());
            if (code != null && customer != null) {
                byCode.putIfAbsent(code, customer);
            }
        }
        return byCode;
    }

    /** Same case-/dash-insensitive normalization the OQC registry lookups use — the workbook often
     *  carries a formatting dash the admin omits when registering. */
    private static String normCode(String v) {
        return v == null ? null : v.trim().toLowerCase().replace("-", "");
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v;
    }

    /** Blank source cell → PENDING (chưa có kết quả), never an invented OK/NG. */
    private static String statusToken(String raw) {
        return raw == null || raw.isBlank() ? "PENDING" : raw;
    }

    private static <T> Map<LocalDate, Long> toMap(List<T> rows,
            Function<T, LocalDate> day, Function<T, Long> count) {
        Map<LocalDate, Long> m = new HashMap<>();
        for (T r : rows) {
            m.put(day.apply(r), count.apply(r));
        }
        return m;
    }
}
