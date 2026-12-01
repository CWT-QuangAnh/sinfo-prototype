package com.smtv.dashboard.mold.cav;

import com.smtv.dashboard.mold.cav.entity.CavMissingNote;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/** Upserts the user-entered "lý do thiếu CAV" note for a CAV-missing event, keyed by IQC lot id.
 *  A blank note clears the entry so the table only holds real notes. Independent of the snapshot,
 *  so notes survive the {@code iqc_cav_missing_event} rewrite. */
@Service
public class CavNoteService {

    private final CavMissingNoteRepository repo;

    public CavNoteService(CavMissingNoteRepository repo) { this.repo = repo; }

    /** Returns the stored note after normalization ({@code null} when cleared). */
    @Transactional
    public String save(Long iqcLotId, String note, String actor) {
        String trimmed = note == null ? "" : note.trim();
        if (trimmed.isEmpty()) {
            repo.deleteByIqcLotId(iqcLotId);
            return null;
        }
        CavMissingNote entity = repo.findById(iqcLotId).orElseGet(() -> {
            CavMissingNote n = new CavMissingNote();
            n.setIqcLotId(iqcLotId);
            return n;
        });
        entity.setNote(trimmed);
        entity.setUpdatedBy(actor);
        entity.setUpdatedAt(Instant.now());
        repo.save(entity);
        return trimmed;
    }
}
