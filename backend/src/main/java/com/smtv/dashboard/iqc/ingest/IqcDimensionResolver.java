package com.smtv.dashboard.iqc.ingest;

import com.smtv.dashboard.etl.validate.DimensionSpec;
import com.smtv.dashboard.master.dimension.entity.DimensionStatus;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.springframework.stereotype.Component;

import java.util.Optional;

/** Resolves a (component, dimensionCode) to its drawing_dimensions id + tolerance window. */
@Component
public class IqcDimensionResolver {

    /**
     * @param drawingDimId FK stored on iqc_measurements.
     * @param spec retained for the b-iqc-ui SPC recomputation path; NOT consumed by Task 10's
     *             verdict logic (which takes the verdict verbatim from the sheet).
     */
    public record Resolved(Long drawingDimId, DimensionSpec spec) {}

    private final DrawingDimensionRepository repo;

    public IqcDimensionResolver(DrawingDimensionRepository repo) { this.repo = repo; }

    public Optional<Resolved> resolve(Long componentId, String dimensionCode) {
        if (componentId == null || dimensionCode == null) return Optional.empty();
        return repo.findFirstByComponentIdAndDimensionCodeAndStatusOrderByEffectiveFromDesc(
                componentId, dimensionCode, DimensionStatus.ACTIVE)
            .map(d -> new Resolved(d.getId(),
                new DimensionSpec(d.getNominal(), d.getToleranceMin(), d.getToleranceMax())));
    }
}
