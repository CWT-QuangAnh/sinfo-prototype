package com.smtv.dashboard.etl.access;

import java.util.List;

public record DeltaResult(List<FileRef> changedFiles, List<String> deletedIds,
                          String folderItemId, String newDeltaLink) {}
