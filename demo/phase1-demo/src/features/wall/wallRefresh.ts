/**
 * Wall tile auto-refresh cadence (single source of truth).
 *
 * Viewers watch the Wall live, so tiles keep polling the latest data — even
 * when the kiosk tab is unfocused (see `refetchIntervalInBackground` on each
 * Wall hook). The read API has no cache and the ETL polls source files on a
 * similar (~15s) interval, so faster polling here directly surfaces fresher data.
 */

/** IQC / OQC / IPQC — live in-process inspection, changes continuously. */
export const WALL_REFRESH_FAST_MS = 15_000;

/** Claim / BTCL / Plan / Mold — slower-moving aggregates. */
export const WALL_REFRESH_SLOW_MS = 60_000;

/**
 * Live "Đo mới nhất" / recent-measurements feeds (IQC + OQC). These poll faster than the tile
 * cadence and intentionally do NOT refetch in the background — they back an interactive on-screen
 * feed, not an unattended kiosk tile.
 */
export const LIVE_FEED_STALE_MS = 5_000;
export const LIVE_FEED_INTERVAL_MS = 10_000;
