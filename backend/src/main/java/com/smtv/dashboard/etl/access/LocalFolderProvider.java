package com.smtv.dashboard.etl.access;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.List;

/** Reads Excel files from a local/SMB-mounted directory. The folder is supplied per call by the
 *  {@code PolledFileSource}, so one bean serves every local source. A missing folder yields an
 *  empty list (a not-yet-mounted share must not crash a poll cycle). */
@Component
public class LocalFolderProvider implements FileAccessProvider {

    private static final Logger log = LoggerFactory.getLogger(LocalFolderProvider.class);

    @Override
    public String providerId() { return "LOCAL"; }

    @Override
    public List<FileRef> list(String folder) throws IOException {
        Path root = Path.of(folder);
        if (!Files.isDirectory(root)) {
            return List.of();
        }
        List<FileRef> refs = new ArrayList<>();
        Files.walkFileTree(root, new SimpleFileVisitor<>() {
            @Override
            public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) {
                // Reuse the attributes the walk already fetched — one stat per file, so over an SMB
                // share we don't pay a second round-trip that Files.walk's isRegularFile check would.
                if (attrs.isRegularFile()) {
                    refs.add(new FileRef(file.toString(), file.getFileName().toString(),
                        attrs.lastModifiedTime().toInstant(), attrs.size(), null, null));
                }
                return FileVisitResult.CONTINUE;
            }

            @Override
            public FileVisitResult visitFileFailed(Path file, IOException exc) {
                // Skip a locked/unreadable entry (e.g. a file mid-write on an SMB share raising a
                // sharing violation) rather than aborting the whole listing — but log at DEBUG so a
                // persistently-skipped file stays diagnosable without spamming the ~60s poll cadence
                // at WARN.
                log.debug("ETL local walk: skipping unreadable entry {} ({})", file, exc.toString());
                return FileVisitResult.CONTINUE;
            }
        });
        return List.copyOf(refs);
    }

    @Override
    public byte[] readBytes(String path) throws IOException {
        return Files.readAllBytes(Path.of(path));
    }
}
