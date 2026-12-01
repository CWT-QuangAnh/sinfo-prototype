package com.smtv.dashboard.etl.access;

import java.io.IOException;
import java.util.List;

/** Fetches file bytes for Excel sources, decoupled from parsing. How bytes are retrieved
 *  (local folder, OneDrive/Graph) is independent of how they are parsed. */
public interface FileAccessProvider {

    /** Stable provider id, e.g. {@code "LOCAL"}, {@code "ONEDRIVE"}. */
    String providerId();

    /** List candidate files directly under {@code folder} (a local path or a drive-relative path). */
    List<FileRef> list(String folder) throws IOException;

    /** Read the full bytes of a file by its {@link FileRef#path()}. */
    byte[] readBytes(String path) throws IOException;
}
