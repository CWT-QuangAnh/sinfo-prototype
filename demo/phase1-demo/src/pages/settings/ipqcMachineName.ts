import { MACHINES } from '@/pages/ipqc/ipqcConfig';

// Single source of the machine display names (Vietnamese, as on the IPQC detail screen). The registry
// stores/filters by the machine SYMBOL (JAM/COIL/…) but the UI shows the full name; this maps one to the
// other. Unknown symbols fall back to the symbol itself so nothing renders blank.
const NAME_BY_ID: Record<string, string> = Object.fromEntries(MACHINES.map((m) => [m.id, m.name]));

export function machineName(id: string): string {
  return NAME_BY_ID[id] ?? id;
}
