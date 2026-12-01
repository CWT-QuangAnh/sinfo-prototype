package com.smtv.dashboard.ph.query;

import com.smtv.dashboard.ph.api.dto.PhSummaryDto;
import com.smtv.dashboard.ph.entity.PhReading;
import com.smtv.dashboard.ph.entity.PhThreshold;
import com.smtv.dashboard.ph.repository.PhReadingRepository;
import com.smtv.dashboard.ph.settings.PhThresholdService;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;

@Service
public class PhSummaryService {

    private static final int SNAPSHOT_ID = 1;

    private final PhReadingRepository repo;
    private final PhThresholdService thresholds;

    public PhSummaryService(PhReadingRepository repo, PhThresholdService thresholds) {
        this.repo = repo;
        this.thresholds = thresholds;
    }

    public PhSummaryDto summary() {
        PhReading r = repo.findById(SNAPSHOT_ID).orElse(null);
        PhThreshold t = thresholds.row();
        Double stp  = r == null ? null : r.getPhStpValue();
        Double wwtp = r == null ? null : r.getPhWwtpValue();
        return new PhSummaryDto(
            r == null ? null : r.getReadAt(),
            stp,  alert(stp,  t.getStpMin(),  t.getStpMax()),  range(t.getStpMin(),  t.getStpMax()),
            wwtp, alert(wwtp, t.getWwtpMin(), t.getWwtpMax()), range(t.getWwtpMin(), t.getWwtpMax()));
    }

    /** Inclusive range: a value alerts only when strictly outside [min, max]. */
    private static boolean alert(Double v, BigDecimal min, BigDecimal max) {
        return v != null && (v < min.doubleValue() || v > max.doubleValue());
    }

    private static String range(BigDecimal min, BigDecimal max) {
        return trim(min) + "-" + trim(max);
    }

    /** "5.00" → "5", "6.50" → "6.5" — the label reads the way the QC sheet writes it. */
    private static String trim(BigDecimal d) {
        return d.stripTrailingZeros().toPlainString();
    }
}
