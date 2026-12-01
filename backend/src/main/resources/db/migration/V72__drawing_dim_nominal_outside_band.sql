-- Allow a drawing nominal that sits OUTSIDE its own acceptance band.
--
-- ck_drawing_tolerance (V2) asserted tolerance_min <= nominal <= tolerance_max. That is wrong for a
-- same-sign deviation pair, which is standard shaft/gear practice on the Japanese drawings this
-- factory works from: "8.568 -0.03/-0.15" (OQC D09A18097001 item No.19 "ĐỘ dày bước răng") accepts
-- [8.418, 8.538] while the drawing's basic size stays 8.568 — above the upper limit. The CHECK forced
-- both ingest paths to throw the spec away: OqcDimensionResolver skipped the dimension entirely (so
-- the item got no SPC band and no ↗ link on the phiếu) and IqcUpserter stored nominal NULL.
--
-- Nominal is a LABEL, not a computation input: SpcStats.compute() takes only (values, lsl, usl), and
-- OqcQueryService.listSpcDimensions filters on the two bounds alone. So keeping the true drawing
-- nominal costs nothing and keeps the master row honest about what the drawing says.
--
-- What still must hold is the bound ORDER, which the old constraint only implied. Replace rather than
-- drop, so an inverted window is still refused by the database.
--
-- Note: DrawingDimensionService.validateTolerance keeps enforcing the stricter
-- min <= nominal <= max for MANUAL master-data entry — deliberately conservative for hand-typed rows;
-- only the ingest paths need the widened rule.
ALTER TABLE drawing_dimensions DROP CONSTRAINT ck_drawing_tolerance;

ALTER TABLE drawing_dimensions
  ADD CONSTRAINT ck_drawing_tolerance_order CHECK (tolerance_min <= tolerance_max);
