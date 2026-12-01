package com.smtv.dashboard.claim.query;

import com.smtv.dashboard.claim.api.dto.ClaimSummaryDto;
import com.smtv.dashboard.claim.repository.ClaimCategoryCount;
import com.smtv.dashboard.claim.repository.ClaimRepository;
import com.smtv.dashboard.settings.entity.ComparisonOperator;
import com.smtv.dashboard.settings.entity.QcTarget;
import com.smtv.dashboard.settings.repository.QcTargetRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Khối-1 summary: year-scoped category counts vs Mục-tiêu targets + active customers.
 *  All three category targets come from the admin QC settings (qc_target), NOT the parsed workbook —
 *  the wall/detail "Mục tiêu" is edited in Settings → Mục tiêu, never sourced from Excel.
 *  Status rule: null target → null; count > target → VUOT; count == target && target > 0 → TOI_HAN;
 *  else DAT. Never recomputed client-side. */
@Service
public class ClaimSummaryService {

    /** Fixed output order; also the severity rank source (index = rank asc). */
    private static final List<String> CATEGORIES = List.of("CLAIM", "QUALITY_INFO", "COOPERATION");

    /** Singleton id of the qc_target settings row (seed V24). */
    private static final short QC_TARGET_ID = 1;

    private final ClaimRepository repo;
    private final QcTargetRepository qcTargetRepo;

    public ClaimSummaryService(ClaimRepository repo, QcTargetRepository qcTargetRepo) {
        this.repo = repo;
        this.qcTargetRepo = qcTargetRepo;
    }

    @Transactional(readOnly = true)
    public ClaimSummaryDto forYear(int year, YearMonth currentMonth) {
        LocalDate from = LocalDate.of(year, 1, 1), to = LocalDate.of(year, 12, 31);
        Map<String, Long> counts = repo.countByCategory(from, to).stream()
            .collect(Collectors.toMap(ClaimCategoryCount::getCategory, ClaimCategoryCount::getCnt));
        int monthCount = (int) repo.sumCounts(currentMonth.atDay(1), currentMonth.atEndOfMonth());

        // Targets are admin-set in QC settings (Settings → Mục tiêu), not parsed from the workbook.
        QcTarget qc = qcTargetRepo.findById(QC_TARGET_ID).orElse(null);

        List<ClaimSummaryDto.CategorySummary> categories = CATEGORIES.stream().map(cat -> {
            int count = counts.getOrDefault(cat, 0L).intValue();
            Integer setting = qc == null ? null : targetSetting(cat, qc);
            BigDecimal value = setting == null ? null : BigDecimal.valueOf(setting);
            // Non-null so the detail page renders the target (it shows the value, not this text).
            String text = value == null ? null : value.toPlainString();
            String op = (qc == null ? ComparisonOperator.EQ : operatorSetting(cat, qc)).name();
            return new ClaimSummaryDto.CategorySummary(cat, count, text, value, op, status(count, value));
        }).toList();

        int totalYear = categories.stream().mapToInt(ClaimSummaryDto.CategorySummary::yearCount).sum();

        List<ClaimSummaryDto.ActiveCustomer> customers = repo.activeCustomers(from, to).stream()
            .map(c -> new ClaimSummaryDto.ActiveCustomer(c.getName(), c.getCategory(), (int) c.getCnt()))
            .sorted(Comparator
                // Relies on the ck_customer_complaints_category CHECK: only the 3 canonical categories exist,
                // else indexOf == -1 and (after .reversed()) an unknown category would sort to the top.
                .comparingInt((ClaimSummaryDto.ActiveCustomer a) -> CATEGORIES.indexOf(a.category())).reversed()
                .thenComparing(Comparator.comparingInt(ClaimSummaryDto.ActiveCustomer::count).reversed())
                .thenComparing(ClaimSummaryDto.ActiveCustomer::name))
            .toList();

        return new ClaimSummaryDto(year, totalYear, monthCount, categories, customers);
    }

    /** Maps a claim category to its admin-set target column in qc_target settings. */
    private static Integer targetSetting(String category, QcTarget qc) {
        return switch (category) {
            case "CLAIM" -> qc.getClaimTarget();
            case "QUALITY_INFO" -> qc.getQualityInfoTarget();
            case "COOPERATION" -> qc.getCooperationTarget();
            default -> null;
        };
    }

    /** Maps a claim category to its admin-set comparison operator in qc_target settings. */
    private static ComparisonOperator operatorSetting(String category, QcTarget qc) {
        return switch (category) {
            case "CLAIM" -> qc.getClaimTargetOp();
            case "QUALITY_INFO" -> qc.getQualityInfoTargetOp();
            case "COOPERATION" -> qc.getCooperationTargetOp();
            default -> ComparisonOperator.EQ;
        };
    }

    private static String status(int count, BigDecimal target) {
        if (target == null) return null;                       // blank target → no status, never invented
        int cmp = BigDecimal.valueOf(count).compareTo(target);
        if (cmp > 0) return "VUOT";
        if (cmp == 0 && target.signum() > 0) return "TOI_HAN";
        return "DAT";
    }
}
