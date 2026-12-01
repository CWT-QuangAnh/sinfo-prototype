package com.smtv.dashboard.etl.access;

import com.microsoft.graph.serviceclient.GraphServiceClient;
import com.microsoft.graph.models.DriveItem;
import com.microsoft.graph.models.DriveItemCollectionResponse;
import com.microsoft.kiota.serialization.ParseNode;

import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

/** OneDrive-for-Business access via Microsoft Graph (app-only), SDK v6 (Kiota-based).
 *  <p>{@link #list(String)} walks the folder <em>recursively</em> so deeply-nested trees (e.g. OQC's
 *  {@code DATA OQC/<Model>/<Mã>/<Năm>/<Tháng>/<file>}) are discovered — a {@code dirInclude} filter
 *  on the source then keeps only the wanted branch. {@link FileRef#path()} carries the full
 *  drive-relative path (so {@code dirInclude} sees real segments and {@link #readBytes(String)} can
 *  re-address the item by path), {@link FileRef#name()} the display filename (matched by the source
 *  glob), and {@link FileRef#etag()} the Graph eTag used to skip unchanged files without downloading. */
public class OneDriveProvider implements FileAccessProvider {

    private final GraphServiceClient graph;
    private final String driveId;

    public OneDriveProvider(GraphServiceClient graph, String driveId) {
        this.graph = graph;
        this.driveId = driveId;
    }

    @Override
    public String providerId() { return "ONEDRIVE"; }

    @Override
    public List<FileRef> list(String folder) throws IOException {
        List<FileRef> out = new ArrayList<>();
        // BFS over the subtree: list one folder's children, queue child folders, recurse. Collect
        // subfolders during iteration and descend after the page completes (don't recurse inside the
        // PageIterator callback).
        Deque<String> queue = new ArrayDeque<>();
        queue.add(normalizeFolder(folder));
        try {
            while (!queue.isEmpty()) {
                String dir = queue.removeFirst();
                listChildren(dir, out, queue);
            }
        } catch (Exception e) {
            throw new IOException("OneDrive list failed for folder " + folder, e);
        }
        return out;
    }

    /** List one folder's direct children: workbook files append to {@code out}; subfolders queue. */
    private void listChildren(String dir, List<FileRef> out, Deque<String> queue) throws Exception {
        // v6: address a folder by path as the item id "root:/<path>:" (itemWithPath was removed),
        // then page over children with a PageIterator to follow @odata.nextLink.
        DriveItemCollectionResponse first = graph.drives().byDriveId(driveId)
            .items().byDriveItemId(itemPath(dir)).children().get();

        var pageIterator = new com.microsoft.graph.core.tasks.PageIterator
                .Builder<DriveItem, DriveItemCollectionResponse>()
            .client(graph)
            .collectionPage(first)
            .collectionPageFactory((ParseNode pn) -> DriveItemCollectionResponse.createFromDiscriminatorValue(pn))
            .processPageItemCallback(item -> {
                if (item.getFolder() != null) {
                    queue.add(childPath(dir, item.getName()));
                } else if (item.getFile() != null && isWorkbook(item.getName())) {
                    OffsetDateTime mod = item.getLastModifiedDateTime();
                    out.add(toRef(childPath(dir, item.getName()), item.getName(),
                        item.getSize() == null ? 0L : item.getSize(),
                        mod == null ? null : mod.toInstant(), item.getETag()));
                }
                return true; // keep iterating
            })
            .build();
        pageIterator.iterate();
    }

    @Override
    public byte[] readBytes(String path) throws IOException {
        // path() is the full drive-relative path → re-address by path (same "root:/<path>:" form).
        try (InputStream in = graph.drives().byDriveId(driveId)
                .items().byDriveItemId(itemPath(path)).content().get()) {
            return in.readAllBytes();
        } catch (Exception e) {
            throw new IOException("OneDrive readBytes failed for path " + path, e);
        }
    }

    /** v6 path-addressing: a drive-relative folder/file becomes the item id {@code "root:/<path>:"}. */
    static String itemPath(String folder) {
        String f = normalizeFolder(folder);
        return "root:/" + f + ":";
    }

    /** Strip leading/trailing slashes and surrounding whitespace from a drive-relative path. */
    static String normalizeFolder(String folder) {
        String f = folder.trim();
        if (f.startsWith("/")) f = f.substring(1);
        if (f.endsWith("/")) f = f.substring(0, f.length() - 1);
        return f;
    }

    /** Join a child name onto its parent folder path with a single '/'. */
    static String childPath(String parent, String name) {
        String p = normalizeFolder(parent);
        return p.isEmpty() ? name : p + "/" + name;
    }

    /** Accept only real Excel workbooks; reject Excel lock files ({@code ~$...}). */
    static boolean isWorkbook(String name) {
        if (name == null || name.startsWith("~$")) return false;
        String lower = name.toLowerCase();
        return lower.endsWith(".xlsx") || lower.endsWith(".xlsm");
    }

    static FileRef toRef(String path, String name, long size, Instant lastModified, String etag) {
        return new FileRef(path, name, lastModified, size, etag, null);
    }
}
