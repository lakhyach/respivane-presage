import test from 'node:test';
import assert from 'node:assert/strict';
import { readBreathingRate, visualTempo, hitQuality } from '../engine.mjs';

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
