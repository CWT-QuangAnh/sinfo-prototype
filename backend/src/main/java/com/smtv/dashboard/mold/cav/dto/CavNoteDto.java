package com.smtv.dashboard.mold.cav.dto;

/** Result of saving a "lý do thiếu CAV" note. {@code note} is the normalized value (null when cleared). */
public record CavNoteDto(long iqcLotId, String note) {}
