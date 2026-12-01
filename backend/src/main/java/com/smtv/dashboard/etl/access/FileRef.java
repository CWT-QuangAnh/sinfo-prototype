package com.smtv.dashboard.etl.access;

import java.time.Instant;

/** A file discovered by a {@link FileAccessProvider}. {@code itemId} is the OneDrive driveItem id
 *  (null for local providers, which key by path). */
public record FileRef(String path, String name, Instant lastModified, long size, String etag, String itemId) {}
