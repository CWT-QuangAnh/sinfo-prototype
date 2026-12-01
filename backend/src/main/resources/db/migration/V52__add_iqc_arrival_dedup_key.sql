-- Canonical dedup identity for an arrival line:
--   drawing_code # supplier # coalesce(plan_receive_date, id_no)
-- supplier = supplier_id when resolved, else normalized supplier_name.
-- All IQC headline counts use COUNT(DISTINCT dedup_key) so logically-identical lines count once.
--
-- NOTE: plan_receive_date is rendered via extract()/lpad() rather than a direct ::text cast.
-- Postgres classifies date_out (and to_char) as STABLE, not IMMUTABLE, because their output can
-- depend on the DateStyle setting — so a generated STORED column cannot use them directly
-- ("generation expression is not immutable"). The extract()/lpad() formulation below is built
-- from IMMUTABLE primitives and always yields a fixed 'YYYY-MM-DD' string.
ALTER TABLE iqc_arrivals ADD COLUMN dedup_key TEXT GENERATED ALWAYS AS (
    coalesce(drawing_code, '') || '#' ||
    coalesce(cast(supplier_id AS text), upper(btrim(coalesce(supplier_name, '')))) || '#' ||
    coalesce(
        lpad(extract(year from plan_receive_date)::int::text, 4, '0') || '-' ||
            lpad(extract(month from plan_receive_date)::int::text, 2, '0') || '-' ||
            lpad(extract(day from plan_receive_date)::int::text, 2, '0'),
        nullif(btrim(coalesce(id_no, '')), ''), '')
) STORED;
