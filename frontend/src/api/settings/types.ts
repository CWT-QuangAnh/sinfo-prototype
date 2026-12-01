/** Settings payloads — mirror the backend `settings` DTOs (numbers come back as JS numbers). */

import type { ComparisonOp } from './operator';

export type QcTarget = {
  claimTarget: number;
  qualityInfoTarget: number;
  cooperationTarget: number;
  btclMaxDefectRate: number;
  iqcOkTarget: number;
  oqcOkTarget: number;
  ipqcTarget: number;
  claimTargetOp: ComparisonOp;
  qualityInfoTargetOp: ComparisonOp;
  cooperationTargetOp: ComparisonOp;
  btclMaxDefectRateOp: ComparisonOp;
  iqcOkTargetOp: ComparisonOp;
  oqcOkTargetOp: ComparisonOp;
  ipqcTargetOp: ComparisonOp;
};

export type AlertRecipient = {
  /** null for rows added in the UI that haven't been persisted yet. */
  id: number | null;
  fullName: string;
  email: string;
  department: string;
  receiveNgMail: boolean;
};

export type AlertConfig = {
  ngMailEnabled: boolean;
  recipients: AlertRecipient[];
};

export type DkmtBounds = {
  tempMin: number | null;
  tempMax: number | null;
  humidityMin: number | null;
  humidityMax: number | null;
};
export type DkmtThresholdArea = {
  id: number;
  name: string;
  factory: string;
  floor: string;
  cold: DkmtBounds;
  hot: DkmtBounds;
};
export type DkmtThresholds = {
  season: 'COLD' | 'HOT';
  areas: DkmtThresholdArea[];
};

/** pH alert bounds, per station (GET/PUT /api/settings/ph-thresholds). */
export interface PhThresholds {
  stpMin: number;
  stpMax: number;
  wwtpMin: number;
  wwtpMax: number;
}

/** Which status bucket the wall "Tuổi thọ khuôn" tile lists first. */
export type MoldTilePriority = 'WARN' | 'OK';

export interface MoldDisplay {
  tilePriority: MoldTilePriority;
  /** Show the "Hết hạn" KPI card on the wall tile. The mold table is unaffected. */
  showExpiredCard: boolean;
}

export interface IpqcDisplay {
  /** Show NG on the wall IPQC tile and the /ipqc list. When false, NG lots are counted/shown as OK. */
  showNg: boolean;
}
