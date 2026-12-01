package com.smtv.dashboard.etl.audit;

import java.io.Serializable;
import java.util.Objects;

public class EtlDeltaCursorId implements Serializable {
    private String providerId;
    private String folder;

    public EtlDeltaCursorId() {}
    public EtlDeltaCursorId(String providerId, String folder) {
        this.providerId = providerId;
        this.folder = folder;
    }
    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof EtlDeltaCursorId that)) return false;
        return Objects.equals(providerId, that.providerId) && Objects.equals(folder, that.folder);
    }
    @Override public int hashCode() { return Objects.hash(providerId, folder); }
}
