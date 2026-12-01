package com.smtv.dashboard.iqc.maintenance;

import com.smtv.dashboard.etl.poll.PolledFileSource;
import com.smtv.dashboard.etl.poll.PolledSourceRegistry;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;

/** Where an IQC lot's measurement workbook lives, and whether it is still there. IQC measurement
 *  files are polled from a LOCAL (UNC / mounted) folder — the {@code iqc-meas} source. */
@Component
public class IqcSourceFiles {

    static final String SOURCE_KEY = "iqc-meas";

    private final PolledSourceRegistry registry;

    public IqcSourceFiles(PolledSourceRegistry registry) { this.registry = registry; }

    public FileStatus status(String path) { return classify(root(), path); }

    public byte[] read(String path) throws IOException { return Files.readAllBytes(Path.of(path)); }

    private Path root() {
        return registry.all().stream()
            .filter(s -> SOURCE_KEY.equals(s.sourceKey()) && "LOCAL".equalsIgnoreCase(s.providerId()))
            .map(PolledFileSource::folder).map(Path::of).findFirst().orElse(null);
    }

    /** MISSING only when the root is readable and the file is not there; an unreadable root (share
     *  offline, wrong account) is UNREACHABLE so nothing gets deleted on a network blip. A path outside
     *  the root (or not a valid path) is UNREACHABLE too: a readable root proves nothing about it. */
    static FileStatus classify(Path root, String path) {
        if (root == null || !Files.isDirectory(root) || !Files.isReadable(root)) return FileStatus.UNREACHABLE;
        if (path == null || path.isBlank()) return FileStatus.MISSING;
        Path file;
        try { file = Path.of(path).toAbsolutePath().normalize(); }
        catch (InvalidPathException e) { return FileStatus.UNREACHABLE; }
        if (!file.startsWith(root.toAbsolutePath().normalize())) return FileStatus.UNREACHABLE;
        return Files.isRegularFile(file) ? FileStatus.PRESENT : FileStatus.MISSING;
    }
}
