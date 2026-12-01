package com.smtv.dashboard.etl.schedule;

import com.smtv.dashboard.etl.audit.EtlFileState;
import com.smtv.dashboard.etl.audit.EtlFileStateRepository;
import com.smtv.dashboard.etl.source.IngestionSource;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * On startup, ensures every registered {@link IngestionSource} has an {@code etl_file_state} row,
 * so {@code GET /etl/files} lists it and {@code POST /etl/files/{id}/rescan} works immediately.
 * In production, file-state rows are seeded as files are discovered; here we seed from the bean set.
 */
@Component
public class EtlSourceRegistrar implements ApplicationRunner {

    private final List<IngestionSource> sources;
    private final EtlFileStateRepository fileStateRepo;

    public EtlSourceRegistrar(List<IngestionSource> sources, EtlFileStateRepository fileStateRepo) {
        this.sources = sources;
        this.fileStateRepo = fileStateRepo;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (IngestionSource s : sources) {
            if (fileStateRepo.findByFilePath(s.filePath()).isEmpty()) {
                EtlFileState state = new EtlFileState();
                state.setFilePath(s.filePath());
                state.setParserType(s.parserType());
                fileStateRepo.save(state);
            }
        }
    }
}
