import { DrawPathExport, PricePoint, SeriesPoint } from "@/lib/types";

// Normalize series to 0..1 by linear scaling on both axes
function normalizeSeries(points: SeriesPoint[]): SeriesPoint[] {
  if (points.length === 0) return points;
  const minTime = Math.min(...points.map((p) => p.time));
  const maxTime = Math.max(...points.map((p) => p.time));
  const minVal = Math.min(...points.map((p) => p.value));
  const maxVal = Math.max(...points.map((p) => p.value));
  const dt = Math.max(1, maxTime - minTime);
  const dv = maxVal - minVal || 1;
  return points.map((p) => ({
    time: (p.time - minTime) / dt,
    value: (p.value - minVal) / dv,
  }));
}

// Resample to N equidistant points using linear interpolation
function resample(points: SeriesPoint[], n: number): SeriesPoint[] {
  if (points.length === 0) return [];
  const sorted = [...points].sort((a, b) => a.time - b.time);
  const result: SeriesPoint[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    // find segment
    let j = 1;
    while (j < sorted.length && (sorted[j].time < t)) j++;
    const p1 = sorted[j - 1] || sorted[0];
    const p2 = sorted[j] || sorted[sorted.length - 1];
    const span = Math.max(1e-6, p2.time - p1.time);
    const alpha = Math.max(0, Math.min(1, (t - p1.time) / span));
    const v = p1.value + (p2.value - p1.value) * alpha;
    result.push({ time: t, value: v });
  }
  return result;
}

// Compute similarity score (0..100) using 1 - mean absolute error between normalized resampled series
export function similarityScore(user: SeriesPoint[], actual: SeriesPoint[]): number {
  const N = 64;
  const u = resample(normalizeSeries(user), N);
  const a = resample(normalizeSeries(actual), N);
  let err = 0;
  for (let i = 0; i < N; i++) {
    err += Math.abs(u[i].value - a[i].value);
  }
  const mae = err / N; // 0..1
  const score = Math.max(0, Math.min(100, Math.round((1 - mae) * 100)));
  return score;
}

// Convert user's draw path (px, with time seconds) plus historical price window into normalized series aligned on time
export function projectDrawToSeries(draw: DrawPathExport, baselinePrice: PricePoint[]): SeriesPoint[] {
  if (draw.points.length === 0) return [];
  // map y pixels to relative value: top -> 1, bottom -> 0
  const points: SeriesPoint[] = draw.points.map((p) => ({
    time: p.t,
    value: 1 - Math.max(0, Math.min(1, p.y / Math.max(1, draw.height))),
  }));
  return points;
}


