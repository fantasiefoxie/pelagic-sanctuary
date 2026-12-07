import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBuild } from './build-loader.mjs';

const {
  clamp, clamp01, lerp, smooth, damp, finite,
  hexToRgb, mixHex, wrapAngle, approachAngle, formatDepth,
} = await loadBuild('util/math.mjs');

function closeTo(actual, expected, epsilon = 1e-12) {
  assert.ok(
    Math.abs(actual - expected) < epsilon,
    `expected ${actual} to be within ${epsilon} of ${expected}`,
  );
}

test('clamp: within range is unchanged, outside values pin to bounds', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
});

test('clamp: works with negative ranges and equal bounds', () => {
  assert.equal(clamp(-7, -10, -5), -7);
  assert.equal(clamp(-3, -10, -5), -5);
  assert.equal(clamp(3, 4, 4), 4);
  assert.equal(clamp(9, 4, 4), 4);
});

test('clamp01: pins to [0, 1]', () => {
  assert.equal(clamp01(0.5), 0.5);
  assert.equal(clamp01(-0.25), 0);
  assert.equal(clamp01(1.25), 1);
});

test('lerp: endpoints and midpoint', () => {
  assert.equal(lerp(0, 10, 0), 0);
  assert.equal(lerp(0, 10, 1), 10);
  assert.equal(lerp(0, 10, 0.5), 5);
  assert.equal(lerp(10, 0, 0.5), 5);
});

test('lerp: t is clamped to [0, 1] (no extrapolation)', () => {
  assert.equal(lerp(0, 10, 2), 10);
  assert.equal(lerp(0, 10, -1), 0);
});

test('smooth: smoothstep endpoints, midpoint and quarter', () => {
  assert.equal(smooth(0), 0);
  assert.equal(smooth(1), 1);
  assert.equal(smooth(0.5), 0.5);
  assert.equal(smooth(0.25), 0.15625);
});

test('smooth: input is clamped to [0, 1]', () => {
  assert.equal(smooth(-3), 0);
  assert.equal(smooth(9), 1);
});

test('damp: rate 0 or dt 0 leaves the value unchanged', () => {
  assert.equal(damp(3, 10, 0, 1), 3);
  assert.equal(damp(3, 10, 5, 0), 3);
});

test('damp: one time-constant moves ~63.2% toward the target', () => {
  closeTo(damp(0, 10, 1, 1), 6.321205588285577, 1e-12);
});

test('damp: long dt converges to the target from either side', () => {
  closeTo(damp(0, 10, 1, 100), 10, 1e-9);
  closeTo(damp(10, 0, 2, 100), 0, 1e-9);
});

test('damp: monotonic approach, never overshoots the target', () => {
  let value = 0;
  for (let i = 0; i < 50; i += 1) {
    const next = damp(value, 10, 3, 1 / 60);
    assert.ok(next >= value && next <= 10, `overshot or reversed: ${value} -> ${next}`);
    value = next;
  }
  assert.ok(value > 9, `should be close to target by now, got ${value}`);
});

test('finite: passes finite values through, replaces non-finite with fallback', () => {
  assert.equal(finite(3.5), 3.5);
  assert.equal(finite(-2), -2);
  assert.equal(finite(0), 0);
  assert.equal(finite(NaN), 0);
  assert.equal(finite(Infinity), 0);
  assert.equal(finite(-Infinity), 0);
  assert.equal(finite(NaN, 7), 7);
  assert.equal(finite(Infinity, -1), -1);
});

test('hexToRgb: 6-digit hex with and without leading #', () => {
  assert.deepEqual(hexToRgb('#ff0000'), [1, 0, 0]);
  assert.deepEqual(hexToRgb('00ff00'), [0, 1, 0]);
  assert.deepEqual(hexToRgb('#0000FF'), [0, 0, 1]);
  assert.deepEqual(hexToRgb('#808080'), [128 / 255, 128 / 255, 128 / 255]);
});

test('hexToRgb: 3-digit hex doubles each nibble', () => {
  assert.deepEqual(hexToRgb('#f00'), [1, 0, 0]);
  assert.deepEqual(hexToRgb('0f0'), [0, 1, 0]);
  assert.deepEqual(hexToRgb('#abc'), [170 / 255, 187 / 255, 204 / 255]);
});

test('hexToRgb: unparseable input falls back to white [1, 1, 1]', () => {
  assert.deepEqual(hexToRgb('#gggggg'), [1, 1, 1]);
  assert.deepEqual(hexToRgb('zzz'), [1, 1, 1]);
});

test('mixHex: endpoints, midpoint and clamping', () => {
  assert.equal(mixHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHex('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mixHex('#ff0000', '#0000ff', 0.5), '#800080');
  assert.equal(mixHex('#000000', '#ffffff', 2), '#ffffff');
  assert.equal(mixHex('#000000', '#ffffff', -1), '#000000');
});

test('wrapAngle: angles inside (-PI, PI] are unchanged', () => {
  assert.equal(wrapAngle(0), 0);
  assert.equal(wrapAngle(1), 1);
  assert.equal(wrapAngle(-1), -1);
  assert.equal(wrapAngle(Math.PI), Math.PI);
  assert.equal(wrapAngle(-Math.PI), -Math.PI);
});

test('wrapAngle: wraps by multiples of 2*PI', () => {
  closeTo(wrapAngle(Math.PI * 1.5), -Math.PI / 2);
  closeTo(wrapAngle(-Math.PI * 1.5), Math.PI / 2);
  closeTo(wrapAngle(Math.PI * 2), 0);
  closeTo(wrapAngle(Math.PI * 6), 0);
  closeTo(wrapAngle(-Math.PI * 4 - 0.5), -0.5 + Math.PI * 2 - Math.PI * 2);
});

test('approachAngle: steps toward target by at most maxStep', () => {
  assert.equal(approachAngle(0, Math.PI / 2, 0.1), 0.1);
  assert.equal(approachAngle(0, -Math.PI / 2, 0.1), -0.1);
  assert.equal(approachAngle(0, 0.05, 0.1), 0.05);
  assert.equal(approachAngle(1, 1, 0.5), 1);
});

test('approachAngle: takes the shortest way around the wrap', () => {
  // From 3.0 to -3.0 the short way is +0.283 rad through PI, not -6 rad.
  closeTo(approachAngle(3.0, -3.0, 0.1), 3.1);
  closeTo(approachAngle(-3.0, 3.0, 0.1), -3.1);
});

test('approachAngle: result is not re-wrapped (current behaviour)', () => {
  // 3.1 > PI, and approachAngle returns it unwrapped.
  assert.ok(approachAngle(3.0, -3.0, 0.5) > Math.PI);
});

test('formatDepth: rounds to whole metres and clamps negatives to 0', () => {
  assert.equal(formatDepth(0), '0 m');
  assert.equal(formatDepth(12.4), '12 m');
  assert.equal(formatDepth(12.5), '13 m');
  assert.equal(formatDepth(-5), '0 m');
  assert.equal(formatDepth(8200), '8200 m');
});
