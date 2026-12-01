package com.smtv.dashboard.plan;

import com.smtv.dashboard.plan.dto.PlanDayNoteDto;
import com.smtv.dashboard.plan.entity.PlanDayNote;
import com.smtv.dashboard.plan.entity.PlanDayNoteId;
import com.smtv.dashboard.plan.repository.PlanDayNoteRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

@Service
public class PlanNoteService {

    private final PlanDayNoteRepository repo;

    public PlanNoteService(PlanDayNoteRepository repo) { this.repo = repo; }

    @Transactional(readOnly = true)
    public PlanDayNoteDto get(LocalDate day, PlanVertical vertical) {
        return repo.findById(new PlanDayNoteId(day, vertical))
            .map(PlanDayNoteDto::from)
            .orElseGet(() -> PlanDayNoteDto.empty(day, vertical));
    }

    /** Upsert keyed by (day, vertical) — the other vertical's note on the same day is never touched.
     *  A blank note deletes the row rather than storing an empty string, so the "Ghi chú" column on the
     *  day list stays truthful about which days actually carry one. */
    @Transactional
    public PlanDayNoteDto save(LocalDate day, PlanVertical vertical, String note, String username) {
        PlanDayNoteId id = new PlanDayNoteId(day, vertical);
        String trimmed = note == null ? "" : note.trim();
        if (trimmed.isEmpty()) {
            repo.findById(id).ifPresent(repo::delete);
            return PlanDayNoteDto.empty(day, vertical);
        }
        PlanDayNote n = repo.findById(id).orElseGet(() -> new PlanDayNote(day, vertical));
        n.setNote(trimmed);
        n.setUpdatedBy(username);
        return PlanDayNoteDto.from(repo.save(n));
    }
}
