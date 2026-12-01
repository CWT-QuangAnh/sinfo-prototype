package com.smtv.dashboard.ph.settings;

import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.ph.entity.PhThreshold;
import com.smtv.dashboard.ph.repository.PhThresholdRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;

/** Read/write the pH alert bounds behind the Settings "Ngưỡng PH" screen and the wall readout. */
@Service
public class PhThresholdService {

    private static final short ROW_ID = 1;

    private final PhThresholdRepository repo;

    public PhThresholdService(PhThresholdRepository repo) {
        this.repo = repo;
    }

    /** The singleton row, seeded by V78. */
    @Transactional(readOnly = true)
    public PhThreshold row() {
        return repo.findById(ROW_ID).orElseThrow(() -> new BusinessException(
            "PH_THRESHOLD_MISSING", "error.ph.threshold.missing", "ph_threshold row 1 missing"));
    }

    @Transactional(readOnly = true)
    public PhThresholdsDto get() {
        PhThreshold t = row();
        return new PhThresholdsDto(t.getStpMin(), t.getStpMax(), t.getWwtpMin(), t.getWwtpMax());
    }

    @Transactional
    public PhThresholdsDto update(PhThresholdsDto dto, Long userId) {
        requireOrdered(dto.stpMin(), dto.stpMax(), "PH_THRESHOLD_STP_RANGE", "error.ph.threshold.stpRange");
        requireOrdered(dto.wwtpMin(), dto.wwtpMax(), "PH_THRESHOLD_WWTP_RANGE", "error.ph.threshold.wwtpRange");
        PhThreshold t = row();
        t.setStpMin(dto.stpMin());
        t.setStpMax(dto.stpMax());
        t.setWwtpMin(dto.wwtpMin());
        t.setWwtpMax(dto.wwtpMax());
        t.setUpdatedAt(Instant.now());
        t.setUpdatedBy(userId);
        repo.save(t);
        return get();
    }

    private void requireOrdered(BigDecimal min, BigDecimal max, String code, String key) {
        if (min.compareTo(max) > 0) {
            throw new BusinessException(code, key, "min " + min + " > max " + max);
        }
    }
}
