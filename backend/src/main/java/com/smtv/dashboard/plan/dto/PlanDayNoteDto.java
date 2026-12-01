package com.smtv.dashboard.plan.dto;

import com.smtv.dashboard.plan.PlanVertical;
import com.smtv.dashboard.plan.entity.PlanDayNote;

import java.time.Instant;
import java.time.LocalDate;

/** A day's note for ONE vertical. A (day, vertical) nobody has written on reads as an empty note (not a
 *  404) — the modal opens the same way for every day. */
public record PlanDayNoteDto(String date, String vertical, String note, String updatedBy,
                             Instant updatedAt) {

    public static PlanDayNoteDto from(PlanDayNote n) {
        return new PlanDayNoteDto(n.getDay().toString(), n.getVertical().name(), n.getNote(),
            n.getUpdatedBy(), n.getUpdatedAt());
    }

    public static PlanDayNoteDto empty(LocalDate day, PlanVertical vertical) {
        return new PlanDayNoteDto(day.toString(), vertical.name(), "", null, null);
    }
}
