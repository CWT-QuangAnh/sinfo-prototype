package com.smtv.dashboard.etl.access;

import com.microsoft.graph.models.DriveItem;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Classifies one delta page of {@link DriveItem}s into folder-index updates, changed workbook
 *  files (with reconstructed paths), and deleted ids. Pure — no IO. */
public final class DeltaTranslator {

    private DeltaTranslator() {}

    /** Classify a set of delta items. Pass ALL drained pages at once (the lister does) so a file
     *  always sees every folder — cross-page ordering (parent folder in a later page) then can't
     *  drop a file. */
    public static DeltaClassification classify(List<DriveItem> items, Map<String, FolderNode> index,
                                               String rootId, String rootPath) {
        Map<String, FolderNode> working = new HashMap<>(index);
        List<FolderNode> folders = new ArrayList<>();
        List<String> deletedIds = new ArrayList<>();

        // First pass: tombstones + folder upserts. A REAL Graph delete carries only {id, deleted} —
        // NO file/folder facet — so detect deletion by getDeleted() BEFORE any facet check.
        for (DriveItem it : items) {
            if (it.getDeleted() != null) {           // tombstone: could be a file or a folder
                deletedIds.add(it.getId());
                working.remove(it.getId());          // if it was a folder, drop it from resolution
                continue;
            }
            if (it.getFolder() != null) {
                String parentId = it.getParentReference() != null ? it.getParentReference().getId() : null;
                FolderNode node = new FolderNode(it.getId(), parentId, it.getName());
                folders.add(node);
                working.put(node.id(), node);
            }
        }

        // Second pass: files (full folder set now known).
        List<FileRef> changed = new ArrayList<>();
        for (DriveItem it : items) {
            if (it.getDeleted() != null || it.getFile() == null) continue;
            String name = it.getName();
            if (!OneDriveProvider.isWorkbook(name)) continue;
            String parentId = it.getParentReference() != null ? it.getParentReference().getId() : null;
            Optional<String> path = DriveTreePathResolver.resolve(working, rootId, rootPath, parentId, name);
            if (path.isEmpty()) continue; // parent still unknown → nightly resync re-enumerates
            Instant mtime = it.getLastModifiedDateTime() != null
                ? it.getLastModifiedDateTime().toInstant() : Instant.EPOCH;
            long size = it.getSize() != null ? it.getSize() : 0L;
            changed.add(new FileRef(path.get(), name, mtime, size, it.getETag(), it.getId()));
        }

        return new DeltaClassification(folders, changed, deletedIds);
    }
}
