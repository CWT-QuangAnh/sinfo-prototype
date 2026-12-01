-- G2 full multi-sheet merge: the matrix is paged by position-set. The main VN page and any
-- continuation sheet carrying the SAME positions share a page (extra cavities/lots just add rows);
-- a continuation sheet with NEW positions becomes its own page. Each dimension result and each
-- defect therefore carries the 1-based page it belongs to, so the read side can group blocks per
-- page (row identity (cav,seq) is independent per page — never merged across sheets).
ALTER TABLE iqc_dimension_results ADD COLUMN sheet_page INT NOT NULL DEFAULT 1;
ALTER TABLE iqc_defects ADD COLUMN sheet_page INT NOT NULL DEFAULT 1;
