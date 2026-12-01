package com.smtv.dashboard.dkmt.query;

import com.smtv.dashboard.dkmt.api.dto.DkmtSummaryDto;
import com.smtv.dashboard.dkmt.config.DkmtProperties;
import com.smtv.dashboard.dkmt.entity.DkmtArea;
import com.smtv.dashboard.dkmt.entity.DkmtAreaThreshold;
import com.smtv.dashboard.dkmt.entity.Season;
import com.smtv.dashboard.dkmt.mqtt.DkmtTelemetryParser;
import com.smtv.dashboard.dkmt.repository.DkmtAreaRepository;
import com.smtv.dashboard.dkmt.repository.DkmtAreaThresholdRepository;
import com.smtv.dashboard.dkmt.repository.DkmtCondensationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Builds the ĐKMT wall summary: one sensor row per area + the active season. An area is in
 *  {@code alert} when its latest reading falls outside its threshold row for the current season;
 *  if an area has no threshold row, falls back to the legacy global {@link DkmtProperties}. */
@Service
public class DkmtSummaryService {

    private final DkmtAreaRepository repo;
    private final DkmtAreaThresholdRepository thresholds;
    private final DkmtSeasonResolver seasons;
    private final DkmtProperties fallback;
    private final DkmtCondensationRepository condensation;

    public DkmtSummaryService(DkmtAreaRepository repo, DkmtAreaThresholdRepository thresholds,
                              DkmtSeasonResolver seasons, DkmtProperties fallback,
                              DkmtCondensationRepository condensation) {
        this.repo = repo;
        this.thresholds = thresholds;
        this.seasons = seasons;
        this.fallback = fallback;
        this.condensation = condensation;
    }

    @Transactional(readOnly = true)
    public DkmtSummaryDto summary() {
        Season season = seasons.current();
        Map<Long, DkmtAreaThreshold> byArea = thresholds.findBySeason(season).stream()
            .collect(Collectors.toMap(DkmtAreaThreshold::getAreaId, Function.identity(), (a, b) -> a));
        List<DkmtSummaryDto.Sensor> sensors = repo.findAllByOrderByDisplayOrderAscIdAsc().stream()
            .map(a -> toSensor(a, byArea.get(a.getId())))
            .toList();
        return new DkmtSummaryDto(sensors, season.name(), condensationVerdict());
    }

    private DkmtSummaryDto.Sensor toSensor(DkmtArea a, DkmtAreaThreshold th) {
        return new DkmtSummaryDto.Sensor(a.getCode(), a.getName(), a.getFactory(), a.getFloor(),
            a.getTemperature(), a.getHumidity(), isAlert(a.getTemperature(), a.getHumidity(), th));
    }

    private boolean isAlert(Double temp, Double hum, DkmtAreaThreshold th) {
        if (th == null) return isAlertGlobal(temp, hum);
        boolean tempBad = temp != null
            && ((th.getTempMin() != null && temp < th.getTempMin())
             || (th.getTempMax() != null && temp > th.getTempMax()));
        boolean humBad = hum != null
            && ((th.getHumidityMin() != null && hum < th.getHumidityMin())
             || (th.getHumidityMax() != null && hum > th.getHumidityMax()));
        return tempBad || humBad;
    }

    private boolean isAlertGlobal(Double temp, Double hum) {
        boolean tempBad = temp != null && (temp < fallback.tempMin() || temp > fallback.tempMax());
        boolean humBad = hum != null && (hum < fallback.humidityMin() || hum > fallback.humidityMax());
        return tempBad || humBad;
    }

    /** Chỉ "OK" của KIZA mới là OK; mọi giá trị khác là NG. Chưa có dòng nào (chưa nhận tin MQTT)
     *  → null, để wall không hiện badge chứ không hiện "OK" bịa ra. */
    private String condensationVerdict() {
        return condensation.findById(DkmtTelemetryParser.FACTORY_KEY)
            .map(c -> "OK".equals(c.getVerdict()) ? "OK" : "NG")
            .orElse(null);
    }
}
