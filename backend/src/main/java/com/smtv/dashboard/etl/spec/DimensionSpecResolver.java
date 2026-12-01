package com.smtv.dashboard.etl.spec;

import com.smtv.dashboard.etl.validate.DimensionSpec;
import com.smtv.dashboard.master.dimension.entity.DimensionStatus;
import com.smtv.dashboard.master.dimension.repository.DrawingDimensionRepository;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Resolves the tolerance {@link DimensionSpec} for a reading from the {@code drawing_dimensions}
 * master (the "spec lookup" the validator needs). An unresolved dimension yields
 * {@link Optional#empty()} so the pipeline falls back to the raw ○/×/△ symbol rather than failing —
 * a missing spec must not drop a reading. Code-only match is best-effort for the skeleton;
 * block parsers resolve component-first later.
 */
@Component
public class DimensionSpecResolver {

    private final DrawingDimensionRepository repo;

    public DimensionSpecResolver(DrawingDimensionRepository repo) {
        this.repo = repo;
    }

    public Optional<DimensionSpec> resolve(String drawingCode, String dimensionCode) {
        if (dimensionCode == null) {
            return Optional.empty();
        }
        return repo.findFirstByDimensionCodeAndStatus(dimensionCode, DimensionStatus.ACTIVE)
            .map(d -> new DimensionSpec(d.getNominal(), d.getToleranceMin(), d.getToleranceMax()));
    }
}
