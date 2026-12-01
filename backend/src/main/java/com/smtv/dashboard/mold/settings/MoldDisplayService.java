package com.smtv.dashboard.mold.settings;

import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.mold.entity.MoldDisplaySetting;
import com.smtv.dashboard.mold.repository.MoldDisplaySettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/** Read/write the wall "Tuổi thọ khuôn" tile ordering preference. */
@Service
public class MoldDisplayService {

    private static final short ROW_ID = 1;

    private final MoldDisplaySettingRepository repo;

    public MoldDisplayService(MoldDisplaySettingRepository repo) {
        this.repo = repo;
    }

    @Transactional(readOnly = true)
    public MoldDisplayDto get() {
        MoldDisplaySetting row = row();
        return new MoldDisplayDto(row.getTilePriority(), row.isShowExpiredCard());
    }

    @Transactional
    public MoldDisplayDto update(MoldDisplayDto dto, Long userId) {
        MoldDisplaySetting row = row();
        row.setTilePriority(dto.tilePriority());
        row.setShowExpiredCard(dto.showExpiredCard());
        row.setUpdatedAt(Instant.now());
        row.setUpdatedBy(userId);
        repo.save(row);
        return get();
    }

    private MoldDisplaySetting row() {
        return repo.findById(ROW_ID).orElseThrow(() -> new BusinessException(
            "MOLD_DISPLAY_MISSING", "error.mold.display.missing", "mold_display_setting row 1 missing"));
    }
}
