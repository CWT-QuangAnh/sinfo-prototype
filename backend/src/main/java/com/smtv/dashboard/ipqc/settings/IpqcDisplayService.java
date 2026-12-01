package com.smtv.dashboard.ipqc.settings;

import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.ipqc.entity.IpqcDisplaySetting;
import com.smtv.dashboard.ipqc.repository.IpqcDisplaySettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/** Read/write the IPQC "show NG" display preference (wall tile + /ipqc list). */
@Service
public class IpqcDisplayService {

    private static final short ROW_ID = 1;

    private final IpqcDisplaySettingRepository repo;

    public IpqcDisplayService(IpqcDisplaySettingRepository repo) {
        this.repo = repo;
    }

    @Transactional(readOnly = true)
    public IpqcDisplayDto get() {
        return new IpqcDisplayDto(row().isShowNg());
    }

    @Transactional
    public IpqcDisplayDto update(IpqcDisplayDto dto, Long userId) {
        IpqcDisplaySetting row = row();
        row.setShowNg(dto.showNg());
        row.setUpdatedAt(Instant.now());
        row.setUpdatedBy(userId);
        repo.save(row);
        return get();
    }

    private IpqcDisplaySetting row() {
        return repo.findById(ROW_ID).orElseThrow(() -> new BusinessException(
            "IPQC_DISPLAY_MISSING", "error.ipqc.display.missing", "ipqc_display_setting row 1 missing"));
    }
}
