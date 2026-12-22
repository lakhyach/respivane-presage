import test from 'node:test';
import assert from 'node:assert/strict';
import { readBreathingRate, readBreathingTrace, relativeTrace, ribbonContour, surfaceBandPoint, readRateQuality, visualTempo, hitQuality } from '../engine.mjs';

test('reads the latest valid SDK breathing rate', () => {
  assert.equal(readBreathingRate({ breathing: { rate: [{ value: 11 }, { value: 14.2 }] } }), 14.2);
  for (const value of [undefined, NaN, 0, -1, '14']) {
    assert.equal(readBreathingRate({ breathing: { rate: [{ value }] } }), null);
  }
  assert.equal(readBreathingRate({}), null);
});
test('clamps animation speed without changing the source reading', () => {
  assert.equal(visualTempo(100), 40);
  assert.equal(visualTempo(1), 4);
  assert.equal(visualTempo(null), 12);
});
test('scores timing windows across cycle boundaries', () => {
  assert.equal(hitQuality(.5), 'Perfect');
  assert.equal(hitQuality(.39), 'Good');
  assert.equal(hitQuality(.99), 'Outside window');
  assert.equal(hitQuality(1.5), 'Perfect');
});
test('accepts timestamped SDK chest samples and preserves stability', () => {
  const trace = sample => readBreathingTrace({ breathing: { upperTrace: [sample] } });
  assert.deepEqual(trace({ value: 2, stable: true, timestamp: 123 }), { value: 2, timestamp: '123', stable: true });
  assert.deepEqual(trace({ value: 2, stable: false, timestamp: 123 }), { value: 2, timestamp: '123', stable: false });
  for (const sample of [{ value: NaN, stable: true, timestamp: 123 }, { value: 2, stable: true }]) assert.equal(trace(sample), null);
});
test('relative scaling waits for variation and bounds outliers', () => {
  assert.equal(relativeTrace([1, 2]), null);
  assert.equal(relativeTrace(Array(8).fill(3)), null);
  const scaled = relativeTrace([0, 1, 2, 3, 4, 5, 6, 100]);
  assert.equal(scaled[0], -1);
  assert.equal(scaled.at(-1), 1);
});
test('ribbon contours preserve live variation and close smoothly', () => {
  const trace = [-1, -.8, -.3, .2, .8, 1, .3, -.2];
  const contour = ribbonContour(trace);
  assert.equal(contour.length, 96);
  assert.equal(contour[0], -1);
  assert.equal(contour[48], -.2);
  assert.ok(Math.abs(contour[95] - contour[0]) < .05);
  assert.equal(ribbonContour([1, 2]), null);
  assert.equal(ribbonContour([...trace.slice(0, 7), NaN]), null);
});
test('distinguishes stable and provisional SDK rates', () => {
  assert.equal(readRateQuality({ breathing: { rate: [{ value: 12, stable: true }] } }), 'stable');
  assert.equal(readRateQuality({ breathing: { rate: [{ value: 12, stable: false }] } }), 'provisional');
  assert.equal(readRateQuality({}), null);
});

test('embeds trace bands on the unit surface across all lanes', () => {
  for (let lane = 0; lane < 12; lane++) {
    for (const value of [-1, 0, 1]) {
      for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const [x, y, z] = surfaceBandPoint(angle, value, lane);
        assert.ok(Math.abs(x*x + y*y + z*z - 1) < 1e-12);
        assert.ok(Math.abs(y) <= .85);
      }
    }
  }
  assert.ok(surfaceBandPoint(0, 1)[1] > surfaceBandPoint(0, -1)[1]);
  assert.ok(surfaceBandPoint(0, 0, 1)[1] > surfaceBandPoint(0, 0, 2)[1]);
});
