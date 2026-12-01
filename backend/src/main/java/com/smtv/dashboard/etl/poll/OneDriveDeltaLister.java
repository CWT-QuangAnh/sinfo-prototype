package com.smtv.dashboard.etl.poll;

import com.microsoft.graph.models.DriveItem;
import com.smtv.dashboard.etl.access.*;
import com.smtv.dashboard.etl.audit.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.util.*;

/** Drives a Graph delta feed for one OneDrive root: bootstraps with a full enum, resumes from the
 *  stored deltaLink, reconstructs paths, and persists the folder index. The cursor's new deltaLink
 *  is returned (not saved here) so the caller can advance it only after downstream processing. */
public class OneDriveDeltaLister {

    private static final Logger log = LoggerFactory.getLogger(OneDriveDeltaLister.class);

    private final DeltaPageSource source;
    private final EtlDeltaCursorRepository cursors;
    private final EtlDriveFolderRepository folderRepo;

    public OneDriveDeltaLister(DeltaPageSource source, EtlDeltaCursorRepository cursors,
                               EtlDriveFolderRepository folderRepo) {
        this.source = source;
        this.cursors = cursors;
        this.folderRepo = folderRepo;
    }

    public DeltaResult pull(String providerId, String folderPath)
            throws IOException, DeltaResyncRequiredException {
        Optional<EtlDeltaCursor> cursor = cursors.findByProviderIdAndFolder(providerId, folderPath);
        String folderItemId = cursor.isPresent() ? cursor.get().getFolderItemId()
                                                  : source.resolveFolderId(folderPath);

        // Drain EVERY page into one buffer before classifying, so a file always sees its parent
        // folder no matter which page it arrived on. A 410 on the resume OR any mid-enum next()
        // (see DeltaPageSource.next, which also maps 410) restarts a full enum from scratch.
        Map<String, FolderNode> index = loadIndex();
        List<DriveItem> all = new ArrayList<>();
        String deltaLink;
        try {
            deltaLink = drain(cursor.isPresent() ? source.resume(cursor.get().getDeltaLink())
                                                 : source.firstPage(folderItemId), all);
        } catch (DeltaResyncRequiredException e) {
            log.warn("Delta token stale for {}/{} — full re-enum: {}", providerId, folderPath, e.getMessage());
            cursors.deleteById(new EtlDeltaCursorId(providerId, folderPath));
            folderRepo.deleteAll();
            index = new HashMap<>();
            all.clear();
            deltaLink = drain(source.firstPage(folderItemId), all);
        }

        DeltaClassification c = DeltaTranslator.classify(all, index, folderItemId, folderPath);
        persistIndex(c.folders());   // upsert only — stale folders are pruned by the nightly resync
        return new DeltaResult(c.changedFiles(), c.deletedIds(), folderItemId, deltaLink);
    }

    /** Follow @odata.nextLink to the end, appending each page's items to {@code out}; returns the
     *  terminal deltaLink. A 410 on any page bubbles up as DeltaResyncRequiredException. */
    private String drain(DeltaPage page, List<DriveItem> out) throws IOException, DeltaResyncRequiredException {
        while (true) {
            out.addAll(page.items());
            if (page.nextLink() != null && !page.nextLink().isEmpty()) {
                page = source.next(page.nextLink());
            } else {
                return page.deltaLink();
            }
        }
    }

    private Map<String, FolderNode> loadIndex() {
        Map<String, FolderNode> index = new HashMap<>();
        for (EtlDriveFolder f : folderRepo.findAll())
            index.put(f.getDriveItemId(), new FolderNode(f.getDriveItemId(), f.getParentId(), f.getName()));
        return index;
    }

    /** Upsert only. Folder deletions are NOT applied incrementally (that would create a crash window
     *  where a replayed page can't resolve files under a just-removed folder); the nightly resync
     *  clears etl_drive_folder and the next bootstrap rebuilds it, pruning anything gone. */
    private void persistIndex(List<FolderNode> upserts) {
        if (upserts.isEmpty()) return;
        List<EtlDriveFolder> rows = new ArrayList<>();
        for (FolderNode n : upserts) rows.add(new EtlDriveFolder(n.id(), n.parentId(), n.name()));
        folderRepo.saveAll(rows);
    }
}
