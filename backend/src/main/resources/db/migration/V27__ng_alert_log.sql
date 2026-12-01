-- NG email alert log: one row per (vertical, lot) we have already emailed about.
-- A row's existence is the idempotency guard — the post-cycle scan only emails lots NOT in here.
CREATE TABLE ng_alert_log (
    id        BIGSERIAL    PRIMARY KEY,
    vertical  VARCHAR(8)   NOT NULL,   -- 'IQC' | 'OQC'
    lot_id    BIGINT       NOT NULL,   -- id of iqc_lots / oqc_lots (not FK-enforced cross-table)
    ng_count  INT          NOT NULL,   -- snapshot of ng_count at send time
    sent_at   TIMESTAMPTZ  NOT NULL,   -- UTC (TIMESTAMPTZ matches every other table; bare TIMESTAMP would break the UTC convention)
    CONSTRAINT uq_ng_alert_log UNIQUE (vertical, lot_id)
);

-- Recency floor / backfill: this feature deploys onto a DB that already holds months of ingested
-- NG lots. Without this, the first polling cycle would email the ENTIRE historical NG backlog in one
-- blast. Pre-seed the log with every existing NG lot so they count as "already alerted" — only NG
-- ingested AFTER this migration triggers an email. (On a fresh/test DB these SELECTs insert nothing.)
INSERT INTO ng_alert_log (vertical, lot_id, ng_count, sent_at)
SELECT 'IQC', id, ng_count, NOW() FROM iqc_lots WHERE ng_count > 0;
INSERT INTO ng_alert_log (vertical, lot_id, ng_count, sent_at)
SELECT 'OQC', id, ng_count, NOW() FROM oqc_lots WHERE ng_count > 0;
