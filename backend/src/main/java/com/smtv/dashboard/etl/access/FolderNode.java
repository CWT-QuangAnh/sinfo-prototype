package com.smtv.dashboard.etl.access;

/** A folder in the OneDrive tree, keyed by driveItem id, used to reconstruct paths from delta
 *  responses (which omit parentReference.path). */
public record FolderNode(String id, String parentId, String name) {}
