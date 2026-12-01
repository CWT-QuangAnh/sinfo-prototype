-- Re-key the arrival dedup identity on ID NO.
--
-- V52 keyed an arrival line as `drawing_code # supplier # coalesce(plan_receive_date, id_no)`,
-- treating id_no as a last-resort fallback. Checking that rule against LỊCH HÀNG VỀ THÁNG 07.2026
-- showed it merges genuinely separate lots: QC numbers each lot in column R (2026.07.001 …
-- 2026.07.211, contiguous, no gaps), and 4 pairs of DIFFERENT ID NOs shared the same
-- (mã bản vẽ, NCC, ngày nhận kế hoạch) and collapsed into one unit — e.g.
--   K09A18097004 / MBV / 2026-07-02  <-  2026.07.030 AND 2026.07.038
-- KH tháng 7 therefore read 207 where the workbook plans 211.
--
-- ID NO is the serial QC assigns per lot, so it IS the identity. The composite survives only as the
-- fallback for the rare line whose ID NO is still blank (1 row of 255 in July 2026) — without it
-- every blank-ID line in a month would collapse into a single key.
--
-- Dedup direction is unchanged for the common case: the factory writes one lot across two lines
-- (split PO/qty) repeating the SAME ID NO, and those still collapse. All 40 repeated ID NOs in the
-- July workbook carried identical (mã bản vẽ, NCC, ngày nhận kế hoạch) — no counter-example.
--
-- NOTE (unchanged from V52): plan_receive_date is rendered via extract()/lpad() rather than a cast
-- or to_char(), which Postgres classifies as STABLE, not IMMUTABLE — a STORED generated column
-- rejects those ("generation expression is not immutable").
--
-- Rebuilding a generated column requires DROP + ADD; the values are recomputed for every existing
-- row on ADD, so no backfill is needed. No index existed on dedup_key, so none is recreated.

ALTER TABLE iqc_arrivals DROP COLUMN dedup_key;

ALTER TABLE iqc_arrivals ADD COLUMN dedup_key TEXT GENERATED ALWAYS AS (
    coalesce(
        nullif(btrim(coalesce(id_no, '')), ''),
        coalesce(drawing_code, '') || '#' ||
        coalesce(cast(supplier_id AS text), upper(btrim(coalesce(supplier_name, '')))) || '#' ||
        coalesce(
            lpad(extract(year from plan_receive_date)::int::text, 4, '0') || '-' ||
                lpad(extract(month from plan_receive_date)::int::text, 2, '0') || '-' ||
                lpad(extract(day from plan_receive_date)::int::text, 2, '0'),
            '')
    )
) STORED;

COMMENT ON COLUMN iqc_arrivals.dedup_key IS
    'Canonical lot identity: ID NO when present, else drawing_code#supplier#plan_receive_date. '
    'All IQC headline counts use COUNT(DISTINCT dedup_key).';
