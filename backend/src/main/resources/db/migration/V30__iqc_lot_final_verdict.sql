-- Inspector's authoritative "Đánh giá cuối cùng" OK/NG checkbox, read verbatim from the report's
-- form controls (D-IQC-1: trust the sheet, never compute the headline judgment). Nullable: legacy
-- files without the checkbox fall back to the computed `status` for display.
ALTER TABLE iqc_lots ADD COLUMN final_verdict VARCHAR(8);
