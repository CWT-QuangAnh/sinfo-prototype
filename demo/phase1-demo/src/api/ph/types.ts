export interface PhSummary {
  readAt: string | null;
  phStpValue: number | null;
  stpAlert: boolean;
  /** Configured bounds pre-formatted by the server, e.g. "5-9" — the wall label and the alert
   *  flag both come from here so they cannot disagree. */
  stpRange: string;
  phWwtpValue: number | null;
  wwtpAlert: boolean;
  wwtpRange: string;
}
