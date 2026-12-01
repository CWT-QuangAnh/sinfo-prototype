-- The PIN phiếu header shows "Bản vẽ bobin" and "Bản vẽ pin" as two separate fields, but the lot row
-- kept only `sku` — whichever of the two labels won. The screen therefore hard-coded one sheet's pair
-- and showed the same bobin number for every model. Keep both labels as parsed.
-- Nullable: only PIN sheets carry these labels, and even there "Bản vẽ pin" is sometimes blank.
ALTER TABLE ipqc_lots ADD COLUMN bobin_drawing_no VARCHAR(60);
ALTER TABLE ipqc_lots ADD COLUMN pin_drawing_no   VARCHAR(60);

COMMENT ON COLUMN ipqc_lots.bobin_drawing_no IS 'Bản vẽ bobin from the PIN sheet header; NULL on other machines';
COMMENT ON COLUMN ipqc_lots.pin_drawing_no IS 'Bản vẽ pin from the PIN sheet header; NULL when the label is blank';
