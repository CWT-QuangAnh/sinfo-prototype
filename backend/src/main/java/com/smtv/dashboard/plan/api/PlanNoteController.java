package com.smtv.dashboard.plan.api;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.common.exception.InvalidEnumValueException;
import com.smtv.dashboard.common.util.Enums;
import com.smtv.dashboard.plan.PlanNoteService;
import com.smtv.dashboard.plan.PlanVertical;
import com.smtv.dashboard.plan.dto.PlanDayNoteDto;
import com.smtv.dashboard.plan.dto.SavePlanNoteRequest;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Locale;

/** The QC note against one Block-06 plan day, per vertical ("vì sao ngày này trễ") — IQC và OQC ghi
 *  riêng vì trễ vì hai lý do khác nhau. Reads are open to any authenticated user; ghi cần quyền
 *  {@code note.edit}. */
@RestController
@RequestMapping("/api/plan/days/{date}/note")
public class PlanNoteController {

    private final PlanNoteService service;

    public PlanNoteController(PlanNoteService service) { this.service = service; }

    @GetMapping
    public ApiEnvelope<PlanDayNoteDto> get(@PathVariable String date,
                                           @RequestParam String vertical) {
        return ApiEnvelope.ok(service.get(parseDay(date), parseVertical(vertical)));
    }

    @PutMapping
    @PreAuthorize("hasAuthority('PERM_note.edit')")
    public ApiEnvelope<PlanDayNoteDto> save(@PathVariable String date,
                                            @RequestParam String vertical,
                                            @Valid @RequestBody SavePlanNoteRequest body,
                                            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(
            service.save(parseDay(date), parseVertical(vertical), body.note(), claims.username()));
    }

    /** Uppercased first so "iqc" from a hand-typed URL is served, not answered with a 400 (mirrors
     *  PlanProgressController's day-lots drill-down). */
    private static PlanVertical parseVertical(String raw) {
        return Enums.parse(PlanVertical.class,
            raw == null ? null : raw.toUpperCase(Locale.ROOT), "vertical");
    }

    /** Parse by hand so a malformed date is a typed 400 (VALIDATION_FAILED envelope), not Spring's raw
     *  type-mismatch response. */
    private static LocalDate parseDay(String raw) {
        try {
            return LocalDate.parse(raw);
        } catch (DateTimeParseException e) {
            throw new InvalidEnumValueException("date", raw);
        }
    }
}
