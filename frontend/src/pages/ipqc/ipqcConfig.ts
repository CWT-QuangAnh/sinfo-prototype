/**
 * IPQC machine and SKU configuration — ported directly from mockup/detail-ipqc.html <script>.
 * All field names and values match the mockup 1:1.
 *
 * cls:    'var'  = variable (has numeric measurements → X̄/Hist/Cpk charts)
 *         'attr' = attribute (visual checks only, no charts)
 * layout: 'rows' | 'pin' | 'weld' | 'grind' — drives phiếu render in Task 13
 * reads:  default reading count per lot
 * extra:  optional extra header fields (PIN machine has bobin/pin drawing refs). Label + the lot field
 *         to read — never a literal value: the drawing numbers differ per model, so a constant here
 *         showed one sheet's pair on every phiếu.
 */

export type MachineCls = 'var' | 'attr';
export type MachineLayout = 'rows' | 'pin' | 'weld' | 'grind';

export interface MachineConfig {
  id: string;
  name: string;
  form: string;
  cls: MachineCls;
  layout: MachineLayout;
  reads: number;
  extra?: { k: string; field: 'bobinDrawingNo' | 'pinDrawingNo' }[];
}

export const MACHINES: MachineConfig[] = [
  { id: 'JAM',  name: 'Máy Jam',           form: 'F01-Q-PR-PR-012', cls: 'var',  layout: 'rows', reads: 8 },
  { id: 'COIL', name: 'Máy quấn dây đồng',  form: 'F01-Q-PR-PR-010', cls: 'var',  layout: 'rows', reads: 8 },
  { id: 'WELD', name: 'Máy khò dây',        form: '—',               cls: 'var',  layout: 'weld', reads: 10 },
  {
    id: 'PIN',  name: 'Máy dập chân pin',   form: 'F07-G-QC-PR-008', cls: 'var',  layout: 'pin',  reads: 10,
    extra: [
      { k: 'Bản vẽ bobin', field: 'bobinDrawingNo' },
      { k: 'Bản vẽ pin', field: 'pinDrawingNo' },
    ],
  },
  { id: 'ASSY', name: 'Máy lắp ráp',        form: '—',               cls: 'attr', layout: 'rows', reads: 7 },
  { id: 'TAPE', name: 'Máy quấn băng dính', form: 'F01-Q-PR-PR-020', cls: 'attr', layout: 'rows', reads: 9 },
  { id: 'GRIND', name: 'Máy mài',            form: 'F02-Q-QC-PR-001', cls: 'var',  layout: 'grind', reads: 10 },
];

// The per-machine "Mã bản vẽ" dropdown options come from the ACTIVE "Mã IPQC" registry entries
// of that machine via GET /api/ipqc/skus (useIpqcSkus); the old static SKUS mockup constant was removed.
