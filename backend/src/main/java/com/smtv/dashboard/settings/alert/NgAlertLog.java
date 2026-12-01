package com.smtv.dashboard.settings.alert;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** One already-emailed NG lot, mapping the V27 {@code ng_alert_log} table. A row exists iff the
 *  post-cycle scan has already sent an email for this (vertical, lot) — the idempotency guard. */
@Entity
@Table(name = "ng_alert_log")
public class NgAlertLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 8)
    private String vertical;

    @Column(name = "lot_id", nullable = false)
    private Long lotId;

    @Column(name = "ng_count", nullable = false)
    private int ngCount;

    @Column(name = "sent_at", nullable = false)
    private Instant sentAt;

    protected NgAlertLog() { } // JPA

    public NgAlertLog(String vertical, Long lotId, int ngCount, Instant sentAt) {
        this.vertical = vertical;
        this.lotId = lotId;
        this.ngCount = ngCount;
        this.sentAt = sentAt;
    }

    public Long getId() { return id; }
    public String getVertical() { return vertical; }
    public Long getLotId() { return lotId; }
    public int getNgCount() { return ngCount; }
    public Instant getSentAt() { return sentAt; }
}
