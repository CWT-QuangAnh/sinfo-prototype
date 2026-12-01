package com.smtv.dashboard.etl.source;

import java.util.List;

/**
 * The one layer that differs between data origins. A new origin = a new {@code IngestionSource}
 * impl only — validation, upsert, audit, API never change. Excel sources read bytes via a
 * {@code FileAccessProvider}; IoT sources stream. SP-CORE ships only {@link FakeIngestionSource}.
 */
public interface IngestionSource {

    /** Stable parser/source type code, e.g. {@code "FAKE"}, {@code "IQC"}. Used in audit rows. */
    String parserType();

    /** Logical file path / reference this source represents (the {@code etl_file_state} key). */
    String filePath();

    /** Read and normalize the current contents into source-agnostic readings. */
    List<RawReading> read();
}
