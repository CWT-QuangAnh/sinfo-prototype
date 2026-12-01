/** Compact a PCS count for the dense wall mold table (block 07).
 *  Real mold data carries 8-digit PCS counts (K = shots × cav); spelled out
 *  with digit grouping they overflow the 458px tile and collide with the next
 *  column. A magnitude string ("18.5M", "750K") is narrower and reads faster on
 *  a wall viewed at distance. Millions keep one decimal so the column width
 *  stays stable across rows; thousands round to a whole K (decimals are noise
 *  at that scale). The caller owns any ▼/sign glyph — pass Math.abs() if you
 *  render the sign yourself. */
export function formatCompactPcs(n: number): string {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}K`;
  return `${sign}${abs}`;
}
