import type { DkmtSummary, DkmtSeason } from '@/api/dkmt/types';

export interface EnvSensor {
  id: string;
  name: string;
  temp: number | null;
  humidity: number | null;
  alert: boolean;
}
export interface EnvGroup {
  factory: string;
  floor: string;
  areas: EnvSensor[];
}
export interface EnvData {
  groups: EnvGroup[];
  season: DkmtSeason;
  condensation: 'OK' | 'NG' | null;
}

/** Group the flat sensor list by (factory, floor) preserving server order. A null factory/floor
 *  falls into a single "—" group so a mis-seeded row never crashes the tile. */
export function toEnvData(s: DkmtSummary | null): EnvData | null {
  if (!s) return null;
  const groups: EnvGroup[] = [];
  const index = new Map<string, EnvGroup>();
  for (const sensor of s.sensors) {
    const factory = sensor.factory || '—';
    const floor = sensor.floor || '—';
    const key = `${factory}|${floor}`;
    let group = index.get(key);
    if (!group) {
      group = { factory, floor, areas: [] };
      index.set(key, group);
      groups.push(group);
    }
    group.areas.push({
      id: sensor.id,
      name: sensor.name,
      temp: sensor.temp,
      humidity: sensor.humidity,
      alert: sensor.alert,
    });
  }
  return { groups, season: s.season, condensation: s.condensation ?? null };
}
