package com.smtv.dashboard.etl.oauth;

import com.microsoft.graph.serviceclient.GraphServiceClient;
import com.smtv.dashboard.etl.access.OneDriveDeltaPageSource;
import com.smtv.dashboard.etl.access.OneDriveProvider;
import com.smtv.dashboard.etl.audit.EtlDeltaCursorRepository;
import com.smtv.dashboard.etl.audit.EtlDriveFolderRepository;
import com.smtv.dashboard.etl.poll.OneDriveDeltaLister;
import com.smtv.dashboard.etl.schedule.EtlProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Wires the OneDrive (Graph) ETL provider only when OneDrive is actually targeted — i.e. a
 *  {@code drive-id} is set AND Graph creds exist. Gating on {@code drive-id} (not just
 *  {@code graph.client-id}) keeps a mail-only Graph deployment from building an OneDrive provider
 *  with a blank drive id, which would fail the default ONEDRIVE poll sources every cycle. The
 *  credential/auth-mode and the shared {@code GraphServiceClient} now live in
 *  {@link com.smtv.dashboard.common.graph.GraphClientConfig}; this factory only adapts that shared
 *  client to the ETL {@link OneDriveProvider}. */
@Configuration
@ConditionalOnExpression("'${smtv.etl.onedrive.drive-id:}' != '' and '${smtv.graph.client-id:}' != ''")
public class GraphClientFactory {

    @Bean
    public OneDriveProvider oneDriveProvider(GraphServiceClient graph, EtlProperties props) {
        return new OneDriveProvider(graph, props.onedrive().driveId());
    }

    @Bean
    public OneDriveDeltaLister oneDriveDeltaLister(GraphServiceClient graph, EtlProperties props,
                                                   EtlDeltaCursorRepository cursors,
                                                   EtlDriveFolderRepository folders) {
        OneDriveDeltaPageSource src = new OneDriveDeltaPageSource(graph, props.onedrive().driveId());
        return new OneDriveDeltaLister(src, cursors, folders);
    }
}
