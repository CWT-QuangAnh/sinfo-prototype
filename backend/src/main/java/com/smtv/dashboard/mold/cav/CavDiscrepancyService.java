package com.smtv.dashboard.mold.cav;

import com.smtv.dashboard.mold.cav.dto.CavDiscrepancyDto;
import com.smtv.dashboard.mold.cav.entity.CavMissingEvent;
import com.smtv.dashboard.mold.cav.entity.CavMissingNote;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Reads the materialized per-event CAV-missing snapshot for a month. No per-request set-diff (R7).
 *  User notes ("lý do thiếu CAV") live in a separate durable table and are joined in by lot id. */
@Service
public class CavDiscrepancyService {

    private final CavMissingEventRepository repo;
    private final CavMissingNoteRepository noteRepo;

    public CavDiscrepancyService(CavMissingEventRepository repo, CavMissingNoteRepository noteRepo) {
        this.repo = repo;
        this.noteRepo = noteRepo;
    }

    @Transactional(readOnly = true)
    public CavDiscrepancyDto byMonth(String periodYm) {
        List<CavMissingEvent> events = repo.findByPeriodYmOrderByInspectionDateDescDrawingCodeAsc(periodYm);
        Map<Long, String> noteByLot = noteRepo.findByIqcLotIdIn(
                        events.stream().map(CavMissingEvent::getIqcLotId).toList()).stream()
                .collect(Collectors.toMap(CavMissingNote::getIqcLotId, CavMissingNote::getNote, (a, b) -> a));
        List<CavDiscrepancyDto.Row> rows = events.stream().map(e -> new CavDiscrepancyDto.Row(
                e.getIqcLotId(), e.getInspectionDate().toString(), e.getDrawingCode(), e.getLotNo(),
                e.getPartName(), e.getSupplierName(), e.getSupplierCode(), e.getTotalCav(), e.getCavRange(),
                e.getMeasuredCount(), CavCsv.decode(e.getMissingCavs()), noteByLot.get(e.getIqcLotId()))).toList();
        boolean frozen = !events.isEmpty() && events.get(0).isFrozen();
        int codes = (int) events.stream().map(CavMissingEvent::getDrawingCode).distinct().count();
        return new CavDiscrepancyDto(periodYm, frozen, codes, rows.size(), rows);
    }
}
