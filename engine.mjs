export function readBreathingRate(metrics) {
  const sample = metrics?.breathing?.rate?.at(-1)?.value;
  return typeof sample === 'number' && Number.isFinite(sample) && sample > 0 ? sample : null;
}

export function readRateQuality(metrics) {
  const sample = metrics?.breathing?.rate?.at(-1);
  if (readBreathingRate(metrics) === null) return null;
  return sample.stable === true ? 'stable' : 'provisional';
}

// Trace stability is inherited from the SDK rate estimate. Preserve that flag
// so the UI can label provisional artistic input explicitly.
export function readBreathingTrace(metrics) {
  const sample = metrics?.breathing?.upperTrace?.at(-1);
  if (!sample || !Number.isFinite(sample.value) || sample.timestamp == null) return null;
  return { value: sample.value, timestamp: String(sample.timestamp), stable: sample.stable === true };
}

// Relative display scaling only. This is not breathing amplitude or a clinical measure.
export function relativeTrace(values) {
  if (values.length < 8) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const low = sorted[Math.floor((sorted.length - 1) * .1)];
  const high = sorted[Math.ceil((sorted.length - 1) * .9)];
  if (!Number.isFinite(low) || !Number.isFinite(high) || high - low < 1e-9) return null;
  return values.map(value => Math.max(-1, Math.min(1, 2 * (value - low) / (high - low) - 1)));
}

// Turn a relative trace into a closed, seam-smoothed contour for one artwork band.
export function ribbonContour(trace, steps = 96) {
  if (!Array.isArray(trace) || trace.length < 8 || trace.some(v => !Number.isFinite(v))) return null;
  return Array.from({ length: steps }, (_, i) => {
    const angle = i / steps * Math.PI * 2;
    const position = (1 - Math.cos(angle)) / 2 * (trace.length - 1);
    const left = Math.floor(position), fraction = position - left;
    return trace[left] * (1 - fraction) + trace[Math.min(left + 1, trace.length - 1)] * fraction;
  });
}

// Embed a captured contour on the unit surface used by the point field.
export function surfaceBandPoint(angle, value, bandIndex = 0) {
  const lane = bandIndex === 0 ? 0 : Math.ceil(bandIndex / 2) * (bandIndex % 2 ? 1 : -1);
  const y = Math.max(-.85, Math.min(.85, lane * .105 + Math.max(-1, Math.min(1, value)) * .18));
  const radius = Math.sqrt(1 - y * y);
  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
}

export function visualTempo(rate) {
  // Clamp only the animation speed. Never alter the displayed SDK reading.
  return Number.isFinite(rate) ? Math.max(4, Math.min(40, rate)) : 12;
}

export function hitQuality(phase) {
  const distance = Math.abs(((phase % 1) + 1) % 1 - 0.5);
  return distance <= 0.055 ? 'Perfect' : distance <= 0.14 ? 'Good' : 'Outside window';
}
