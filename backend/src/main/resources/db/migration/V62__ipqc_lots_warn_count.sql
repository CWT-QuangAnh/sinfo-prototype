-- V62: per-lot count of Sát NG (△) dimensions, powering the IPQC "Đánh giá" WARN filter
-- (mirrors iqc_lots.warn_count / oqc_lots.warn_count). Backfilled to 0; recomputed on next ingest.
ALTER TABLE ipqc_lots ADD COLUMN warn_count INTEGER NOT NULL DEFAULT 0;
