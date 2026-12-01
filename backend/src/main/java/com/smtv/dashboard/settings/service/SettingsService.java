package com.smtv.dashboard.settings.service;

import com.smtv.dashboard.settings.dto.AlertConfigDto;
import com.smtv.dashboard.settings.dto.AlertRecipientDto;
import com.smtv.dashboard.settings.dto.QcTargetDto;
import com.smtv.dashboard.settings.entity.AlertConfig;
import com.smtv.dashboard.settings.entity.AlertRecipient;
import com.smtv.dashboard.settings.entity.QcTarget;
import com.smtv.dashboard.settings.repository.AlertConfigRepository;
import com.smtv.dashboard.settings.repository.AlertRecipientRepository;
import com.smtv.dashboard.settings.repository.QcTargetRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

/**
 * Reads/writes the two singleton settings rows ({@code qc_target}, {@code alert_config}) and the
 * recipient list. The alerts save replaces the whole recipient list to mirror the mockup's single
 * "Lưu cảnh báo" button. Config storage only — no email is dispatched.
 */
@Service
public class SettingsService {

    private static final short SINGLETON_ID = 1;

    private final QcTargetRepository targetRepo;
    private final AlertConfigRepository configRepo;
    private final AlertRecipientRepository recipientRepo;

    public SettingsService(QcTargetRepository targetRepo,
                           AlertConfigRepository configRepo,
                           AlertRecipientRepository recipientRepo) {
        this.targetRepo = targetRepo;
        this.configRepo = configRepo;
        this.recipientRepo = recipientRepo;
    }

    @Transactional(readOnly = true)
    public QcTargetDto getTargets() {
        return toDto(loadTargets());
    }

    @Transactional
    public QcTargetDto updateTargets(QcTargetDto dto, Long userId) {
        QcTarget t = loadTargets();
        t.setClaimTarget(dto.claimTarget());
        t.setQualityInfoTarget(dto.qualityInfoTarget());
        t.setCooperationTarget(dto.cooperationTarget());
        t.setBtclMaxDefectRate(dto.btclMaxDefectRate());
        t.setIqcOkTarget(dto.iqcOkTarget());
        t.setOqcOkTarget(dto.oqcOkTarget());
        t.setIpqcTarget(dto.ipqcTarget());
        t.setClaimTargetOp(dto.claimTargetOp());
        t.setQualityInfoTargetOp(dto.qualityInfoTargetOp());
        t.setCooperationTargetOp(dto.cooperationTargetOp());
        t.setBtclMaxDefectRateOp(dto.btclMaxDefectRateOp());
        t.setIqcOkTargetOp(dto.iqcOkTargetOp());
        t.setOqcOkTargetOp(dto.oqcOkTargetOp());
        t.setIpqcTargetOp(dto.ipqcTargetOp());
        t.setUpdatedAt(Instant.now());
        t.setUpdatedBy(userId);
        return toDto(targetRepo.save(t));
    }

    @Transactional(readOnly = true)
    public AlertConfigDto getAlerts() {
        return new AlertConfigDto(
                loadConfig().isNgMailEnabled(),
                recipientRepo.findAllByOrderBySortOrderAscIdAsc().stream().map(SettingsService::toDto).toList());
    }

    @Transactional
    public AlertConfigDto updateAlerts(AlertConfigDto dto, Long userId) {
        AlertConfig config = loadConfig();
        config.setNgMailEnabled(dto.ngMailEnabled());
        config.setUpdatedAt(Instant.now());
        config.setUpdatedBy(userId);
        configRepo.save(config);

        // The recipient list is fully replaced on each save, matching the mockup's single button.
        recipientRepo.deleteAllInBatch();
        List<AlertRecipientDto> incoming = dto.recipients();
        for (int i = 0; i < incoming.size(); i++) {
            AlertRecipientDto r = incoming.get(i);
            AlertRecipient e = new AlertRecipient();
            e.setFullName(r.fullName());
            e.setEmail(r.email());
            e.setDepartment(r.department());
            e.setReceiveNgMail(Boolean.TRUE.equals(r.receiveNgMail()));
            e.setSortOrder(i + 1);
            recipientRepo.save(e);
        }
        return getAlerts();
    }

    private QcTarget loadTargets() {
        return targetRepo.findById(SINGLETON_ID)
                .orElseThrow(() -> new IllegalStateException("qc_target singleton row missing (seed V24)"));
    }

    private AlertConfig loadConfig() {
        return configRepo.findById(SINGLETON_ID)
                .orElseThrow(() -> new IllegalStateException("alert_config singleton row missing (seed V24)"));
    }

    private static QcTargetDto toDto(QcTarget t) {
        return new QcTargetDto(
                t.getClaimTarget(), t.getQualityInfoTarget(), t.getCooperationTarget(),
                t.getBtclMaxDefectRate(), t.getIqcOkTarget(), t.getOqcOkTarget(), t.getIpqcTarget(),
                t.getClaimTargetOp(), t.getQualityInfoTargetOp(), t.getCooperationTargetOp(),
                t.getBtclMaxDefectRateOp(), t.getIqcOkTargetOp(), t.getOqcOkTargetOp(), t.getIpqcTargetOp());
    }

    private static AlertRecipientDto toDto(AlertRecipient r) {
        return new AlertRecipientDto(r.getId(), r.getFullName(), r.getEmail(),
                r.getDepartment(), r.isReceiveNgMail());
    }
}
