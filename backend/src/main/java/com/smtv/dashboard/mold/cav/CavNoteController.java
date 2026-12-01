package com.smtv.dashboard.mold.cav;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.mold.cav.dto.CavNoteDto;
import com.smtv.dashboard.mold.cav.dto.SaveCavNoteRequest;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The QC note against one CAV-missing inspection event ("vì sao lô này thiếu CAV"). Kept separate from
 *  the view-only {@link CavDiscrepancyController}; ghi cần quyền {@code note.edit}.
 *  A blank note clears it. Notes are joined into the discrepancy list by lot id. */
@RestController
@RequestMapping("/api/iqc/cav-discrepancy/{iqcLotId}/note")
public class CavNoteController {

    private final CavNoteService service;

    public CavNoteController(CavNoteService service) { this.service = service; }

    @PutMapping
    @PreAuthorize("hasAuthority('PERM_note.edit')")
    public ApiEnvelope<CavNoteDto> save(@PathVariable long iqcLotId,
                                        @Valid @RequestBody SaveCavNoteRequest body,
                                        @AuthenticationPrincipal JwtClaims claims) {
        String saved = service.save(iqcLotId, body.note(), claims.username());
        return ApiEnvelope.ok(new CavNoteDto(iqcLotId, saved));
    }
}
