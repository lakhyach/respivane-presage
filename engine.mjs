export function readBreathingRate(metrics) {
  const sample = metrics?.breathing?.rate?.at(-1)?.value;
  return typeof sample === 'number' && Number.isFinite(sample) && sample > 0 ? sample : null;
}

export function visualTempo(rate) {
  // Clamp only the animation speed. Never alter the displayed SDK reading.
  return Number.isFinite(rate) ? Math.max(4, Math.min(40, rate)) : 12;
}

export function hitQuality(phase) {
  const distance = Math.abs(((phase % 1) + 1) % 1 - 0.5);
  return distance <= 0.055 ? 'Perfect' : distance <= 0.14 ? 'Good' : 'Outside window';
}
