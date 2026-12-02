/**
 * Lot status → dark `.chip` colour variant, shared by the lot status pill (IqcStatusChip) and the
 * IQC/OQC phiếu header verdict chips, which each kept an identical local copy. Typed as
 * Record<string, string> (not to a specific enum) so both the IQC and OQC status unions index it
 * without coupling this module to either enum.
 */
export const LOT_STATUS_CHIP: Record<string, string> = {
  OK: 'chip-green',
  NG: 'chip-red',
  PARTIAL_OK: 'chip-yellow',
  PENDING: 'chip-cyan',
};
