package com.smtv.dashboard.etl.access;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Reconstructs a drive-relative file path by walking a folder-id index up to the scoped root. */
public final class DriveTreePathResolver {

    private DriveTreePathResolver() {}

    public static Optional<String> resolve(Map<String, FolderNode> index, String rootId,
                                           String rootPath, String parentId, String fileName) {
        List<String> parts = new ArrayList<>();
        String cur = parentId;
        while (cur != null && !cur.equals(rootId)) {
            FolderNode n = index.get(cur);
            if (n == null) return Optional.empty();   // chain broken → unresolvable
            parts.add(n.name());
            cur = n.parentId();
        }
        if (cur == null) return Optional.empty();      // never reached the scoped root
        Collections.reverse(parts);
        StringBuilder sb = new StringBuilder(rootPath);
        for (String p : parts) sb.append('/').append(p);
        sb.append('/').append(fileName);
        return Optional.of(sb.toString());
    }
}
