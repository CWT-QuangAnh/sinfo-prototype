/** Backend DTO for the ĐKMT wall tile (GET /dashboard/dkmt/summary). The FE mapper groups
 *  sensors by factory·floor; `season` drives the footer chip + which standard is active. */
export interface DkmtSensor {
  id: string; // stable area code (React key)
  name: string; // display label, e.g. "Lắp ráp"
  factory: string; // e.g. "NM1"
  floor: string; // e.g. "T2"
  temp: number | null;
  humidity: number | null;
  alert: boolean;
}

export type DkmtSeason = 'COLD' | 'HOT';

export interface DkmtSummary {
  sensors: DkmtSensor[];
  season: DkmtSeason;
  /** Phán định "Ngưng tụ" cấp nhà máy từ KIZA. null = chưa nhận tin MQTT nào. */
  condensation: 'OK' | 'NG' | null;
}
