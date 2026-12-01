package com.smtv.dashboard.plan.repository;

import com.smtv.dashboard.plan.entity.PlanDayNote;
import com.smtv.dashboard.plan.entity.PlanDayNoteId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface PlanDayNoteRepository extends JpaRepository<PlanDayNote, PlanDayNoteId> {

    /** Every note in the window, both verticals — one query for the whole day list, not one per day. */
    List<PlanDayNote> findByDayBetween(LocalDate from, LocalDate to);
}
