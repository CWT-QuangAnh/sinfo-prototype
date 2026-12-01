package com.smtv.dashboard.plan.entity;

import com.smtv.dashboard.plan.PlanVertical;

import java.io.Serializable;
import java.time.LocalDate;
import java.util.Objects;

/** Khoá của một ghi chú kế hoạch: (ngày, vertical). Ngày kế hoạch không có dòng riêng ở đâu khác, còn
 *  IQC và OQC ghi chú độc lập trên cùng một ngày — nên cả hai vế đều là khoá. */
public class PlanDayNoteId implements Serializable {

    private LocalDate day;
    private PlanVertical vertical;

    public PlanDayNoteId() {}

    public PlanDayNoteId(LocalDate day, PlanVertical vertical) {
        this.day = day;
        this.vertical = vertical;
    }

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PlanDayNoteId that)) return false;
        return Objects.equals(day, that.day) && vertical == that.vertical;
    }

    @Override public int hashCode() { return Objects.hash(day, vertical); }
}
