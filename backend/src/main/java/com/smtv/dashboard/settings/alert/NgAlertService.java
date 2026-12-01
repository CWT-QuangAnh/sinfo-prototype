package com.smtv.dashboard.settings.alert;

import com.smtv.dashboard.common.mail.HtmlMailSender;
import com.smtv.dashboard.settings.entity.AlertConfig;
import com.smtv.dashboard.settings.entity.AlertRecipient;
import com.smtv.dashboard.settings.repository.AlertConfigRepository;
import com.smtv.dashboard.settings.repository.AlertRecipientRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/**
 * Post-ETL-cycle NG email dispatcher. Finds NG rows (IQC+OQC) dated TODAY and not yet in
 * {@code ng_alert_log}, sends one consolidated Vietnamese email, then logs them.
 *
 * <p>Neither vertical reads its verdict from a measurement file: IQC takes the "Chất lượng" column of
 * LỊCH HÀNG VỀ ({@code iqc_arrivals}) and OQC the "KẾT QUẢ" column of the production plan
 * ({@code oqc_arrivals}) — those are QC's own calls, while the measured {@code ng_count} is a derived
 * number that can disagree. See {@link NgAlertLogRepository}.
 *
 * <p>Scope — only rows dated the current factory-local day are alerted (IQC: "Ngày yêu cầu nhận kết
 * quả đo"; OQC: inspection date). An NG row from an earlier day (backfill, late re-ingest, a folder
 * catching up) is out of scope entirely: the mail is a live signal about today's line, not a
 * historical digest.
 *
 * <p>NOT {@code @Transactional}: the blocking mail send (SMTP or Graph) must NOT happen inside an open DB transaction
 * (it would pin a pooled connection across the network round-trip / TCP timeout every cycle). The
 * reads return fully-materialized projections (no lazy loading), and each log row is saved in its own
 * implicit transaction AFTER a successful send. This is deliberately at-least-once — if a save fails
 * after the email went out, only the un-logged tail re-sends next cycle. Never throws: a mail failure
 * must not abort the ETL cycle (mirrors FilePollingService's per-failure isolation).
 *
 * <p>By design, a row is alerted at most once: the log key is (vertical, lot_id), and a re-ingested
 * row keeps its id (upsert by natural key). "A log row exists" means "already alerted", so a verdict
 * that flips back and forth in the workbook still yields a single email.
 */
@Service
public class NgAlertService {

    private static final Logger log = LoggerFactory.getLogger(NgAlertService.class);
    private static final short CONFIG_ID = 1;

    /** "Today" is the factory's day, not the server's UTC day — a lot inspected at 08:00 local on the
     *  16th is dated 2026-06-16 in the workbook, while UTC is still on the 15th until 07:00 local. */
    public static final ZoneId FACTORY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final AlertConfigRepository configRepo;
    private final AlertRecipientRepository recipientRepo;
    private final NgAlertLogRepository logRepo;
    private final HtmlMailSender mailSender;
    private final NgEmailRenderer renderer;
    private final String fromAddress;

    public NgAlertService(AlertConfigRepository configRepo,
                          AlertRecipientRepository recipientRepo,
                          NgAlertLogRepository logRepo,
                          HtmlMailSender mailSender,
                          NgEmailRenderer renderer,
                          @Value("${smtv.alert.from-address}") String fromAddress) {
        this.configRepo = configRepo;
        this.recipientRepo = recipientRepo;
        this.logRepo = logRepo;
        this.mailSender = mailSender;
        this.renderer = renderer;
        this.fromAddress = fromAddress;
    }

    public void scanAndDispatch() {
        AlertConfig config = configRepo.findById(CONFIG_ID).orElse(null);
        if (config == null) {
            // Seed row missing (V24) — log loud rather than fail silently, but never break the ETL cycle.
            log.warn("NG alert: alert_config singleton (id=1) missing — alerts disabled until seeded");
            return;
        }
        if (!config.isNgMailEnabled()) {
            return; // master gate off
        }

        LocalDate today = LocalDate.now(FACTORY_ZONE);
        List<NgAlertItem> items = collectUnalerted(today);
        if (items.isEmpty()) {
            return;
        }

        List<String> recipients = recipientRepo.findAllByOrderBySortOrderAscIdAsc().stream()
            .filter(AlertRecipient::isReceiveNgMail)
            .map(AlertRecipient::getEmail)
            .toList();
        if (recipients.isEmpty()) {
            log.warn("NG alert: {} NG lot(s) detected but no recipient has receiveNgMail=true — not sending",
                items.size());
            return;
        }

        try {
            mailSender.send(fromAddress, recipients,
                renderer.subject(items.size(), today),
                renderer.html(items));
        } catch (Exception e) {
            // EMAIL_SEND_FAILED — do NOT log rows, so these lots are retried next cycle.
            log.error("NG alert send failed (EMAIL_SEND_FAILED): {} — {} lot(s) will retry next cycle",
                e.getMessage(), items.size());
            return;
        }

        Instant now = Instant.now();
        for (NgAlertItem it : items) {
            // ng_count is a legacy snapshot column (NOT NULL since V27): both verticals now take their
            // verdict from a plan/arrival file, which states NG/OK without a defect count — so 0.
            logRepo.save(new NgAlertLog(it.logVertical(), it.refId(), 0, now));
        }
        log.info("NG alert sent: {} lot(s) to {} recipient(s)", items.size(), recipients.size());
    }

    private List<NgAlertItem> collectUnalerted(LocalDate day) {
        List<NgAlertItem> items = new ArrayList<>();
        for (NgAlertRow r : logRepo.findUnalertedIqcNgArrivals(day)) {
            items.add(toItem("IQC", NgAlertLogRepository.IQC_ARRIVAL_VERTICAL, r));
        }
        for (NgAlertRow r : logRepo.findUnalertedOqcNgLots(day)) {
            items.add(toItem("OQC", "OQC", r));
        }
        return items;
    }

    private static NgAlertItem toItem(String vertical, String logVertical, NgAlertRow r) {
        return new NgAlertItem(vertical, logVertical, r.getId(), r.getComponentCode(), r.getName(),
            r.getPartner(), r.getInspectionDate());
    }
}
