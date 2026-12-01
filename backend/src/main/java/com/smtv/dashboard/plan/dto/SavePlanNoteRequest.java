package com.smtv.dashboard.plan.dto;

import jakarta.validation.constraints.Size;

/** Body of PUT /api/plan/days/{date}/note?vertical=IQC|OQC. A blank note clears that day's note for
 *  that vertical only (see PlanNoteService.save). */
public record SavePlanNoteRequest(@Size(max = 2000) String note) {}
