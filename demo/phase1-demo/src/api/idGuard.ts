/**
 * Guard for React Query detail hooks keyed off a numeric route param (a lot / mold id).
 *
 * The detail query must stay disabled until a real, positive id is known, so a still-resolving or
 * malformed route param (NaN, 0, negative) never fires a request to `/.../NaN`. Extracted verbatim
 * from the per-vertical detail hooks (IQC / OQC / IPQC lot detail, mold retired usage-history) that
 * all repeated this exact predicate.
 */
export const isValidId = (id: number): boolean => Number.isFinite(id) && id > 0;
