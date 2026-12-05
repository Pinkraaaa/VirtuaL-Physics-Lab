/**
 * Laws of Reflection: experiment model (no DOM code).
 * Initial conditions, valid ranges, measurement rules and the analysis of recorded readings.
 */
export const REFLECTION = {
  incidence: { min: 0, max: 85, step: 1, default: 30 },
  targetAngles: [20, 30, 40, 50, 60, 70],
  protractorResolutions: [1, 0.5], // degrees
};

/** Round a value to the resolution of the instrument (e.g. 1° or 0.5°). */
export function roundTo(value, resolution) {
  const r = Math.round(value / resolution) * resolution;
  return Number(r.toFixed(resolution < 1 ? 1 : 0));
}

/**
 * Turn the exact angles from the ray model into what a student would read.
 * realistic: adds a small reading error (up to ±0.5 of the resolution) before rounding,
 * like a real student reading a protractor scale.
 */
export function readAngle(exact, resolution = 1, realistic = false, rand = Math.random) {
  const noise = realistic ? (rand() - 0.5) * resolution * 1.2 : 0;
  return roundTo(Math.max(0, exact + noise), resolution);
}

/** Validate an angle typed by a student. Returns an error message or null. */
export function validateAngle(value, label = 'Angle') {
  if (value === '' || value === null || value === undefined) return `${label} is required.`;
  const n = Number(value);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  if (n < 0 || n > 90) return `${label} must be between 0° and 90°, measured from the normal.`;
  return null;
}

/** Least-squares straight line y = m x + c. Returns null for fewer than 2 distinct x. */
export function linearFit(points) {
  const n = points.length;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const p of points) { sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y; }
  const den = n * sxx - sx * sx;
  if (Math.abs(den) < 1e-9) return null;
  const m = (n * sxy - sx * sy) / den;
  const c = (sy - m * sx) / n;
  return { m, c };
}

/**
 * Analyse the results table for the reflection experiment.
 * readings: [{ i, r }] in degrees.
 */
export function analyseReflection(readings) {
  const rows = readings.filter((p) => Number.isFinite(p.i) && Number.isFinite(p.r));
  if (!rows.length) return null;
  const diffs = rows.map((p) => Math.abs(p.i - p.r));
  const meanDiff = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  const maxDiff = Math.max(...diffs);
  const fit = linearFit(rows.map((p) => ({ x: p.i, y: p.r })));
  const distinct = new Set(rows.map((p) => p.i)).size;
  let conclusion;
  if (rows.length < 3 || distinct < 3) {
    conclusion = 'Record at least three different angles of incidence before drawing a conclusion.';
  } else if (maxDiff <= 1.5 && fit && Math.abs(fit.m - 1) < 0.05) {
    conclusion = 'For every reading the angle of reflection equals the angle of incidence within the reading precision. The graph of r against i is a straight line through the origin with gradient close to 1, so the second law of reflection is verified.';
  } else {
    conclusion = 'Some readings differ by more than the protractor precision. Check that the ray strikes the mirror exactly where the normal meets it and that the protractor is centred on that point, then repeat those readings.';
  }
  return { count: rows.length, distinct, meanDiff, maxDiff, fit, conclusion };
}
