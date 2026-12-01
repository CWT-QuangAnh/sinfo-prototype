package com.smtv.dashboard.ipqc.plan;

import com.smtv.dashboard.ipqc.entity.IpqcMachinePlan;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface IpqcMachinePlanRepository extends JpaRepository<IpqcMachinePlan, Long> {

    Optional<IpqcMachinePlan> findByPlanMonthAndMachine(String planMonth, String machine);

    List<IpqcMachinePlan> findByPlanMonth(String planMonth);

    @Query("SELECT DISTINCT p.planMonth FROM IpqcMachinePlan p ORDER BY p.planMonth DESC")
    List<String> findDistinctPlanMonths();
}
