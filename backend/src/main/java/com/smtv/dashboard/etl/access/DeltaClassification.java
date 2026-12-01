package com.smtv.dashboard.etl.access;

import java.util.List;

public record DeltaClassification(List<FolderNode> folders, List<FileRef> changedFiles,
                                  List<String> deletedIds) {}
