package com.smtv.dashboard.common.dto;

import org.springframework.data.domain.Page;

public record PageMeta(
    int page, int size, long totalElements, int totalPages,
    boolean first, boolean last, int numberOfElements
) {
    public static PageMeta of(Page<?> p) {
        return new PageMeta(
            p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages(),
            p.isFirst(), p.isLast(), p.getNumberOfElements()
        );
    }
}
