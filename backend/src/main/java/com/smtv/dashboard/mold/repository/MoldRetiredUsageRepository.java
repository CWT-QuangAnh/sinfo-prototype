package com.smtv.dashboard.mold.repository;

import com.smtv.dashboard.mold.entity.MoldRetiredUsage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MoldRetiredUsageRepository extends JpaRepository<MoldRetiredUsage, Long> {

    /** One mold's points, oldest period first. The only NULL period_month is the FY2016 annual column,
     *  which also carries the smallest period_year — so period_year ASC alone places it first; the month
     *  NULLS position never decides anything. (If an annual point were ever added to a year that also has
     *  months, this would need an explicit NULLS FIRST, since Postgres ASC defaults to NULLS LAST.) */
    List<MoldRetiredUsage> findByRetiredLogIdOrderByPeriodYearAscPeriodMonthAsc(Long retiredLogId);
}
