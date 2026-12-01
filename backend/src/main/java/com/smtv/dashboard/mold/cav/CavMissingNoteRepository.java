package com.smtv.dashboard.mold.cav;

import com.smtv.dashboard.mold.cav.entity.CavMissingNote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface CavMissingNoteRepository extends JpaRepository<CavMissingNote, Long> {

    /** Batch-load notes for the lots on a page, so the read joins in one query (no N+1). */
    List<CavMissingNote> findByIqcLotIdIn(Collection<Long> iqcLotIds);

    @Modifying
    @Query("DELETE FROM CavMissingNote n WHERE n.iqcLotId = :lotId")
    void deleteByIqcLotId(@Param("lotId") Long lotId);
}
