export function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function stdDev(xs: number[]): number {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

export interface Histogram {
  counts: number[];
  edges: number[]; // length = counts.length + 1
}

export function histogram(xs: number[], bins: number): Histogram {
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  const width = (max - min) / bins || 1;
  const edges = Array.from({ length: bins + 1 }, (_, i) => min + i * width);
  const counts = new Array(bins).fill(0);
  for (const x of xs) {
    const idx = Math.min(bins - 1, Math.floor((x - min) / width));
    counts[idx] += 1;
  }
  return { counts, edges };
}

export function cpk(xs: number[], usl: number, lsl: number): number {
  const m = mean(xs);
  const s = stdDev(xs);
  return Math.min(usl - m, m - lsl) / (3 * s);
}
