package com.smtv.dashboard.etl.access;

import java.io.IOException;

/** Graph seam for delta paging, so {@code OneDriveDeltaLister} is testable without a live tenant. */
public interface DeltaPageSource {
    String resolveFolderId(String folderPath) throws IOException;
    DeltaPage firstPage(String folderItemId) throws IOException;
    // next() and resume() both map Graph 410 to DeltaResyncRequiredException — a token can expire
    // mid-enumeration (on a nextLink), not only on resume.
    DeltaPage next(String nextLink) throws IOException, DeltaResyncRequiredException;
    DeltaPage resume(String deltaLink) throws IOException, DeltaResyncRequiredException;
}
