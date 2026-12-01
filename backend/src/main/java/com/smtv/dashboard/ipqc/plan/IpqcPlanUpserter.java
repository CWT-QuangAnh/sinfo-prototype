package com.smtv.dashboard.ipqc.plan;

import com.smtv.dashboard.ipqc.entity.IpqcMachinePlan;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * Idempotently writes one {@link MachinePlanRow} into {@code ipqc_machine_plan}, keyed by
 * (plan_month, machine). If a row already exists the counts and source path are refreshed;
 * if it is new it is inserted. Never throws — callers should handle exceptions themselves.
 */
@Component
public class IpqcPlanUpserter {

    /** Mirrors IqcArrivalUpserter.Stats — compact outcome carried back to the caller. */
    public record Stats(int inserted, int updated) {}

    private final IpqcMachinePlanRepository repo;

    public IpqcPlanUpserter(IpqcMachinePlanRepository repo) {
        this.repo = repo;
    }

    @Transactional
    public Stats upsert(MachinePlanRow row, String sourcePath) {
        IpqcMachinePlan plan = repo.findByPlanMonthAndMachine(row.planMonth(), row.machine())
            .orElse(null);
        if (plan == null) {
            plan = new IpqcMachinePlan();
            plan.setPlanMonth(row.planMonth());
            plan.setMachine(row.machine());
        }
        plan.setPlannedCount(row.plannedCount());
        plan.setActualCount(row.actualCount());
        plan.setSourceFilePath(sourcePath);
        plan.setImportedAt(Instant.now());
        boolean isNew = plan.getId() == null;
        repo.save(plan);
        return isNew ? new Stats(1, 0) : new Stats(0, 1);
    }
}
