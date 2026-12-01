package com.smtv.dashboard.dkmt.settings;

import com.smtv.dashboard.common.exception.BusinessException;
import com.smtv.dashboard.dkmt.entity.DkmtArea;
import com.smtv.dashboard.dkmt.entity.DkmtAreaThreshold;
import com.smtv.dashboard.dkmt.entity.Season;
import com.smtv.dashboard.dkmt.query.DkmtSeasonResolver;
import com.smtv.dashboard.dkmt.repository.DkmtAreaRepository;
import com.smtv.dashboard.dkmt.repository.DkmtAreaThresholdRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Read/write ĐKMT per-area seasonal thresholds for the Settings editor. */
@Service
public class DkmtThresholdService {

    private final DkmtAreaRepository areas;
    private final DkmtAreaThresholdRepository thresholds;
    private final DkmtSeasonResolver seasons;

    public DkmtThresholdService(DkmtAreaRepository areas, DkmtAreaThresholdRepository thresholds,
                                DkmtSeasonResolver seasons) {
        this.areas = areas;
        this.thresholds = thresholds;
        this.seasons = seasons;
    }

    @Transactional(readOnly = true)
    public DkmtThresholdsDto get() {
        List<DkmtThresholdsDto.Area> rows = areas.findAllByOrderByDisplayOrderAscIdAsc().stream()
            .map(a -> new DkmtThresholdsDto.Area(a.getId(), a.getName(), a.getFactory(), a.getFloor(),
                bounds(a.getId(), Season.COLD), bounds(a.getId(), Season.HOT)))
            .toList();
        return new DkmtThresholdsDto(seasons.current().name(), rows);
    }

    private DkmtThresholdsDto.Bounds bounds(Long areaId, Season s) {
        return thresholds.findByAreaIdAndSeason(areaId, s)
            .map(t -> new DkmtThresholdsDto.Bounds(t.getTempMin(), t.getTempMax(),
                                                   t.getHumidityMin(), t.getHumidityMax()))
            .orElse(new DkmtThresholdsDto.Bounds(null, null, null, null));
    }

    @Transactional
    public DkmtThresholdsDto update(DkmtThresholdsDto dto) {
        for (DkmtThresholdsDto.Area a : dto.areas()) {
            validate(a.cold());
            validate(a.hot());
            DkmtArea area = areas.findById(a.id())
                .orElseThrow(() -> new BusinessException("DKMT_THRESHOLD_AREA_NOT_FOUND",
                    "dkmt.threshold.areaNotFound", "Area not found: " + a.id()));
            upsert(area.getId(), Season.COLD, a.cold());
            upsert(area.getId(), Season.HOT, a.hot());
        }
        return get();
    }

    private void validate(DkmtThresholdsDto.Bounds b) {
        if (b == null) return;
        if (b.tempMin() != null && b.tempMax() != null && b.tempMax() < b.tempMin())
            throw new BusinessException("DKMT_THRESHOLD_TEMP_RANGE",
                "dkmt.threshold.tempRange", "temp max < temp min");
        if (b.humidityMin() != null && b.humidityMax() != null && b.humidityMax() < b.humidityMin())
            throw new BusinessException("DKMT_THRESHOLD_HUM_RANGE",
                "dkmt.threshold.humRange", "humidity max < humidity min");
    }

    private void upsert(Long areaId, Season season, DkmtThresholdsDto.Bounds b) {
        DkmtAreaThreshold row = thresholds.findByAreaIdAndSeason(areaId, season)
            .orElseGet(DkmtAreaThreshold::new);
        row.setAreaId(areaId);
        row.setSeason(season);
        row.setTempMin(b == null ? null : b.tempMin());
        row.setTempMax(b == null ? null : b.tempMax());
        row.setHumidityMin(b == null ? null : b.humidityMin());
        row.setHumidityMax(b == null ? null : b.humidityMax());
        thresholds.save(row);
    }
}
