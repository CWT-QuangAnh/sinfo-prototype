package com.smtv.dashboard.ipqc.query;

import com.smtv.dashboard.ipqc.api.dto.IpqcMachineProgressDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcMachineSummaryDto;
import com.smtv.dashboard.ipqc.api.dto.IpqcSummaryDto;
import com.smtv.dashboard.ipqc.entity.IpqcMachinePlan;
import com.smtv.dashboard.ipqc.plan.IpqcMachinePlanRepository;
import com.smtv.dashboard.ipqc.repository.IpqcLotRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class IpqcSummaryService {

    /** Stable display order for the 7 wall machines; GRIND is appended after the original six. */
    private static final List<String> DISPLAY_ORDER =
        List.of("JAM", "COIL", "WELD", "PIN", "ASSY", "TAPE", "GRIND");

    private final IpqcMachinePlanRepository repo;
    private final IpqcLotRepository lotRepo;

    public IpqcSummaryService(IpqcMachinePlanRepository repo, IpqcLotRepository lotRepo) {
        this.repo = repo;
        this.lotRepo = lotRepo;
    }

    @Transactional(readOnly = true)
    public IpqcSummaryDto forMonth(String ym) {
        String resolvedMonth = resolveMonth(ym);
        if (resolvedMonth == null) {
            return new IpqcSummaryDto("", 0.0, 0, 0, 0, List.of());
        }

        List<IpqcMachinePlan> rows = repo.findByPlanMonth(resolvedMonth);

        Map<String, IpqcMachinePlan> byMachine = rows.stream()
            .collect(Collectors.toMap(IpqcMachinePlan::getMachine, Function.identity()));

        // done = lots actually ingested this month, NOT the plan workbook's hand-typed "actual"
        // column: the bar is a measurement-progress bar, so its numerator must be work the detail
        // screen can show rows for. Only the denominator (planned) still comes from the plan.
        Map<String, Integer> doneByMachine = countLotsByMachine(resolvedMonth);

        List<IpqcMachineProgressDto> machines = DISPLAY_ORDER.stream()
            // A machine measured but absent from the plan workbook still belongs on the wall —
            // dropping it would hide its lots from a tile whose OK/NG cards already count them.
            .filter(id -> byMachine.containsKey(id) || doneByMachine.containsKey(id))
            .map(id -> {
                IpqcMachinePlan p = byMachine.get(id);
                return new IpqcMachineProgressDto(
                    id,
                    doneByMachine.getOrDefault(id, 0),
                    p == null ? 0 : p.getPlannedCount());
            })
            .toList();

        IpqcLotRepository.VerdictCounts counts = countVerdicts(null, resolvedMonth);
        int okCount   = asInt(counts == null ? null : counts.getOkCount());
        int warnCount = asInt(counts == null ? null : counts.getWarnCount());
        int ngCount   = asInt(counts == null ? null : counts.getNgCount());

        // Pass rate, the same formula OQC's tile uses — so the one "Mục tiêu ≥ 99.3%" target reads the
        // same on both. Sát NG is deliberately absent from the denominator: it overlaps OK and NG
        // (see IpqcLotRepository.countVerdicts) and would double-count. A month with no measured lot
        // has no pass rate at all, so it is 0, not a division by zero.
        int judged = okCount + ngCount;
        double okPercent = judged == 0 ? 0.0 : (double) okCount / judged;

        return new IpqcSummaryDto(
            resolvedMonth,
            okPercent,
            okCount,
            warnCount,
            ngCount,
            machines);
    }

    /**
     * The /ipqc screen's four KPI cards for one machine tab: the plan workbook's target plus the
     * month's measured OK / Sát NG / NG for that machine only. The three measured numbers reuse the
     * list filter's buckets so a card's number equals the row count clicking it produces.
     */
    @Transactional(readOnly = true)
    public IpqcMachineSummaryDto forMachine(String machine, String month) {
        int planned = repo.findByPlanMonthAndMachine(month, machine)
            .map(IpqcMachinePlan::getPlannedCount)
            .orElse(0);

        IpqcLotRepository.VerdictCounts counts = countVerdicts(machine, month);

        return new IpqcMachineSummaryDto(
            machine,
            month,
            planned,
            asInt(counts == null ? null : counts.getOkCount()),
            asInt(counts == null ? null : counts.getWarnCount()),
            asInt(counts == null ? null : counts.getNgCount()));
    }

    /**
     * OK / Sát NG / NG over the month's inspection dates, for one machine or (null) all of them. The
     * plan table is keyed by a `YYYY-MM` string while lots are keyed by date, so the month is widened
     * to its day range here. A month string the caller made up (unparseable) yields no counts,
     * mirroring how it already yields no plan rows — it must not 500 the whole wall tile.
     */
    private IpqcLotRepository.VerdictCounts countVerdicts(String machine, String month) {
        YearMonth ym = parseMonth(month);
        return ym == null ? null : lotRepo.countVerdicts(machine, ym.atDay(1), ym.atEndOfMonth());
    }

    /** Measured lots per machine for the month, keyed by machine id; empty for an unparseable month. */
    private Map<String, Integer> countLotsByMachine(String month) {
        YearMonth ym = parseMonth(month);
        if (ym == null) {
            return Map.of();
        }
        return lotRepo.countLotsByMachine(ym.atDay(1), ym.atEndOfMonth()).stream()
            .collect(Collectors.toMap(
                IpqcLotRepository.MachineLotCount::getMachine,
                c -> (int) c.getLotCount()));
    }

    private static YearMonth parseMonth(String month) {
        try {
            return YearMonth.parse(month);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    /** SUM over an empty range is NULL in SQL — an empty month is 0 lots, not a crash. */
    private static int asInt(Long v) {
        return v == null ? 0 : v.intValue();
    }

    private String resolveMonth(String ym) {
        if (ym != null && !ym.isBlank()) {
            return ym;
        }
        List<String> months = repo.findDistinctPlanMonths();
        return months.isEmpty() ? null : months.get(0);
    }
}
