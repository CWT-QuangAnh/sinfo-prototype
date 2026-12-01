package com.smtv.dashboard.etl.access;

import com.microsoft.graph.drives.item.items.item.delta.DeltaGetResponse;
import com.microsoft.graph.models.DriveItem;
import com.microsoft.graph.models.odataerrors.ODataError;
import com.microsoft.graph.serviceclient.GraphServiceClient;

import java.io.IOException;
import java.util.List;

/** Graph SDK v6 implementation. Selects a narrow field set and $top=999; resumes from opaque
 *  deltaLinks via withUrl; maps HTTP 410 to {@link DeltaResyncRequiredException}. */
public class OneDriveDeltaPageSource implements DeltaPageSource {

    private static final String[] SELECT = {
        "id", "name", "file", "folder", "deleted", "eTag", "size", "lastModifiedDateTime", "parentReference"
    };

    private final GraphServiceClient graph;
    private final String driveId;

    public OneDriveDeltaPageSource(GraphServiceClient graph, String driveId) {
        this.graph = graph;
        this.driveId = driveId;
    }

    @Override
    public String resolveFolderId(String folderPath) throws IOException {
        try {
            DriveItem item = graph.drives().byDriveId(driveId)
                .items().byDriveItemId("root:/" + folderPath + ":").get();
            if (item == null || item.getId() == null)
                throw new IOException("OQC folder not found: " + folderPath);
            return item.getId();
        } catch (ODataError e) {
            throw new IOException("resolveFolderId failed for " + folderPath, e);
        }
    }

    @Override
    public DeltaPage firstPage(String folderItemId) throws IOException {
        try {
            DeltaGetResponse r = graph.drives().byDriveId(driveId)
                .items().byDriveItemId(folderItemId).delta().get(cfg -> {
                    cfg.queryParameters.select = SELECT;
                    cfg.queryParameters.top = 999;
                });
            return toPage(r);
        } catch (ODataError e) {
            throw new IOException("delta firstPage failed", e);
        }
    }

    @Override
    public DeltaPage next(String nextLink) throws IOException, DeltaResyncRequiredException {
        return byUrl(nextLink, "delta next failed");
    }

    @Override
    public DeltaPage resume(String deltaLink) throws IOException, DeltaResyncRequiredException {
        return byUrl(deltaLink, "delta resume failed");
    }

    /** Follow an opaque next/delta URL, mapping Graph 410 to a resync signal. */
    private DeltaPage byUrl(String url, String failMsg) throws IOException, DeltaResyncRequiredException {
        try {
            DeltaGetResponse r = graph.drives().byDriveId(driveId)
                .items().byDriveItemId("root").delta().withUrl(url).get();
            return toPage(r);
        } catch (ODataError e) {
            if (e.getResponseStatusCode() == 410) {
                String code = e.getError() != null ? e.getError().getCode() : "resyncRequired";
                throw new DeltaResyncRequiredException("410 " + code);
            }
            throw new IOException(failMsg, e);
        }
    }

    private static DeltaPage toPage(DeltaGetResponse r) {
        List<DriveItem> items = r.getValue() != null ? r.getValue() : List.of();
        return new DeltaPage(items, r.getOdataNextLink(), r.getOdataDeltaLink());
    }
}
