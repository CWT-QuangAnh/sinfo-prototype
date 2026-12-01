-- V19__drop_oqc_dimension_results.sql — retire the legacy per-dimension verdict table.
-- Its verdict role moved to oqc_lot_items.verdict (V18). Deferred from V18 so the mapped
-- OqcDimensionResult entity (removed in this same change) and its table disappear together,
-- keeping Hibernate ddl-auto=validate satisfied at every commit in between.
DROP TABLE oqc_dimension_results;
