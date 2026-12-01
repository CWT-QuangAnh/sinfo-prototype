package com.smtv.dashboard.mold.cav.dto;

import jakarta.validation.constraints.Size;

/** Body of PUT /api/iqc/cav-discrepancy/{iqcLotId}/note. A blank note clears it (see CavNoteService.save). */
public record SaveCavNoteRequest(@Size(max = 2000) String note) {}
