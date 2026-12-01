package com.smtv.dashboard.iqc.maintenance;

import com.smtv.dashboard.iqc.entity.IqcDimensionResult;
import com.smtv.dashboard.iqc.entity.ToleranceSource;
import com.smtv.dashboard.master.dimension.entity.DrawingDimension;

final class ToleranceMismatchFinder {
    private ToleranceMismatchFinder() {}

    /** True when this lot read its own window from the file and that window is not master's. */
    static boolean isMismatch(IqcDimensionResult r, DrawingDimension master) {
        if (r.getToleranceSource() != ToleranceSource.FILE) return false;
        if (r.getToleranceMin() == null || r.getToleranceMax() == null) return false;
        if (master.getToleranceMin() == null || master.getToleranceMax() == null) return true;
        return r.getToleranceMin().compareTo(master.getToleranceMin()) != 0
            || r.getToleranceMax().compareTo(master.getToleranceMax()) != 0;
    }
}
