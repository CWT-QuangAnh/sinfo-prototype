package com.smtv.dashboard.settings.controller;

import com.smtv.dashboard.auth.jwt.JwtClaims;
import com.smtv.dashboard.common.dto.ApiEnvelope;
import com.smtv.dashboard.dkmt.settings.DkmtThresholdService;
import com.smtv.dashboard.dkmt.settings.DkmtThresholdsDto;
import com.smtv.dashboard.ipqc.settings.IpqcDisplayDto;
import com.smtv.dashboard.ipqc.settings.IpqcDisplayService;
import com.smtv.dashboard.mold.settings.MoldDisplayDto;
import com.smtv.dashboard.mold.settings.MoldDisplayService;
import com.smtv.dashboard.ph.settings.PhThresholdService;
import com.smtv.dashboard.ph.settings.PhThresholdsDto;
import com.smtv.dashboard.settings.dto.AlertConfigDto;
import com.smtv.dashboard.settings.dto.QcTargetDto;
import com.smtv.dashboard.settings.service.SettingsService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Settings ({@code /api/settings}): QC targets + NG-alert config. Đọc chỉ cần đăng nhập; mỗi mục ghi
 *  có quyền riêng (settings.targets.edit / settings.alerts.edit / settings.dkmt.edit /
 *  settings.ph.edit / settings.mold.edit / settings.ipqc.edit). */
@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final SettingsService svc;
    private final DkmtThresholdService dkmt;
    private final PhThresholdService ph;
    private final MoldDisplayService mold;
    private final IpqcDisplayService ipqc;

    public SettingsController(SettingsService svc, DkmtThresholdService dkmt,
                              PhThresholdService ph, MoldDisplayService mold,
                              IpqcDisplayService ipqc) {
        this.svc = svc;
        this.dkmt = dkmt;
        this.ph = ph;
        this.mold = mold;
        this.ipqc = ipqc;
    }

    @GetMapping("/targets")
    public ApiEnvelope<QcTargetDto> getTargets() {
        return ApiEnvelope.ok(svc.getTargets());
    }

    @PutMapping("/targets")
    @PreAuthorize("hasAuthority('PERM_settings.targets.edit')")
    public ApiEnvelope<QcTargetDto> updateTargets(
            @Valid @RequestBody QcTargetDto req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(svc.updateTargets(req, claims.userId()));
    }

    @GetMapping("/alerts")
    public ApiEnvelope<AlertConfigDto> getAlerts() {
        return ApiEnvelope.ok(svc.getAlerts());
    }

    @PutMapping("/alerts")
    @PreAuthorize("hasAuthority('PERM_settings.alerts.edit')")
    public ApiEnvelope<AlertConfigDto> updateAlerts(
            @Valid @RequestBody AlertConfigDto req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(svc.updateAlerts(req, claims.userId()));
    }

    @GetMapping("/dkmt-thresholds")
    public ApiEnvelope<DkmtThresholdsDto> getDkmtThresholds() {
        return ApiEnvelope.ok(dkmt.get());
    }

    @PutMapping("/dkmt-thresholds")
    @PreAuthorize("hasAuthority('PERM_settings.dkmt.edit')")
    public ApiEnvelope<DkmtThresholdsDto> updateDkmtThresholds(@RequestBody DkmtThresholdsDto req) {
        return ApiEnvelope.ok(dkmt.update(req));
    }

    @GetMapping("/ph-thresholds")
    public ApiEnvelope<PhThresholdsDto> getPhThresholds() {
        return ApiEnvelope.ok(ph.get());
    }

    @PutMapping("/ph-thresholds")
    @PreAuthorize("hasAuthority('PERM_settings.ph.edit')")
    public ApiEnvelope<PhThresholdsDto> updatePhThresholds(
            @Valid @RequestBody PhThresholdsDto req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(ph.update(req, claims.userId()));
    }

    @GetMapping("/mold-display")
    public ApiEnvelope<MoldDisplayDto> getMoldDisplay() {
        return ApiEnvelope.ok(mold.get());
    }

    @PutMapping("/mold-display")
    @PreAuthorize("hasAuthority('PERM_settings.mold.edit')")
    public ApiEnvelope<MoldDisplayDto> updateMoldDisplay(
            @Valid @RequestBody MoldDisplayDto req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(mold.update(req, claims.userId()));
    }

    @GetMapping("/ipqc-display")
    public ApiEnvelope<IpqcDisplayDto> getIpqcDisplay() {
        return ApiEnvelope.ok(ipqc.get());
    }

    @PutMapping("/ipqc-display")
    @PreAuthorize("hasAuthority('PERM_settings.ipqc.edit')")
    public ApiEnvelope<IpqcDisplayDto> updateIpqcDisplay(
            @Valid @RequestBody IpqcDisplayDto req,
            @AuthenticationPrincipal JwtClaims claims) {
        return ApiEnvelope.ok(ipqc.update(req, claims.userId()));
    }
}
