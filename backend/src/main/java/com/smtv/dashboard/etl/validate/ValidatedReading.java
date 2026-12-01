package com.smtv.dashboard.etl.validate;

import com.smtv.dashboard.etl.source.RawReading;

/** A {@link RawReading} after validation, carrying the resolved {@link Judgment}. */
public record ValidatedReading(RawReading raw, Judgment judgment) {}
