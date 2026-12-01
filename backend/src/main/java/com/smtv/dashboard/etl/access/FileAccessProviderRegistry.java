package com.smtv.dashboard.etl.access;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Resolves a {@link FileAccessProvider} by its {@code providerId} (e.g. {@code "LOCAL"},
 *  {@code "ONEDRIVE"}). Spring injects every provider bean on the classpath. */
@Component
public class FileAccessProviderRegistry {

    private final Map<String, FileAccessProvider> byId;

    public FileAccessProviderRegistry(List<FileAccessProvider> providers) {
        this.byId = providers.stream()
            .collect(Collectors.toMap(FileAccessProvider::providerId, Function.identity()));
    }

    /** @throws IllegalArgumentException if no provider is registered for {@code providerId}. */
    public FileAccessProvider get(String providerId) {
        FileAccessProvider p = byId.get(providerId);
        if (p == null) {
            throw new IllegalArgumentException("No FileAccessProvider for id " + providerId);
        }
        return p;
    }
}
