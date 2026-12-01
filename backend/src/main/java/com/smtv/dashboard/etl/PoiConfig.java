package com.smtv.dashboard.etl;

import jakarta.annotation.PostConstruct;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;

/**
 * Relaxes Apache POI's zip-bomb guard for all workbook parsing in the JVM.
 *
 * <p>POI rejects any zip entry whose (uncompressed / compressed) size ratio falls below
 * {@link ZipSecureFile#MIN_INFLATE_RATIO} (default 0.01) as a suspected zip bomb. Legitimate
 * factory workbooks embed vector images (e.g. {@code xl/media/image3.emf}) that compress far
 * better than that — one real BTCL file hit ratio 0.0093 — so the guard false-positives and the
 * whole ingest fails with "Zip bomb detected!". These files come from the trusted internal
 * fileserver, so we disable the ratio check globally (the setting is a static JVM-wide switch).
 */
@Configuration
public class PoiConfig {

    private static final Logger log = LoggerFactory.getLogger(PoiConfig.class);

    @PostConstruct
    void relaxZipInflateRatio() {
        ZipSecureFile.setMinInflateRatio(0);
        log.info("POI zip inflate-ratio guard disabled (setMinInflateRatio=0) for trusted factory workbooks");
    }
}
