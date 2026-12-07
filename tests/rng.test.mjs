import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBuild } from './build-loader.mjs';

const { Rng, hashString, dailyWorldSeed } = await loadBuild('core/rng.mjs');

// Exact stream pinned from the current src/core/rng.ts implementation
// (mulberry32-style). If the algorithm changes, these pins must change
// deliberately — they are the regression tripwire.
test('rng: seed 42 first five next() values are pinned', () => {
  const rng = new Rng(42);
  const values = Array.from({ length: 5 }, () => rng.next());
  assert.deepEqual(values, [
    0.6011037519201636,
    0.44829055899754167,
    0.8524657934904099,
    0.6697340414393693,
    0.17481389874592423,
  ]);
});

test('rng: seed 1 first value is pinned', () => {
  assert.equal(new Rng(1).next(), 0.6270739405881613);
});

test('rng: same seed reproduces the same stream, different seeds differ', () => {
  const a = new Rng(1234);
  const b = new Rng(1234);
  assert.deepEqual(
    Array.from({ length: 20 }, () => a.next()),
    Array.from({ length: 20 }, () => b.next()),
  );
  assert.notEqual(new Rng(1234).next(), new Rng(1235).next());
});

test('rng: next() stays in [0, 1) over many draws', () => {
  const rng = new Rng(99);
  for (let i = 0; i < 1000; i += 1) {
    const value = rng.next();
    assert.ok(value >= 0 && value < 1, `draw ${i} out of range: ${value}`);
  }
});

test('rng: seed 0 falls back to the 0x9e3779b9 stream', () => {
  assert.equal(new Rng(0).next(), 0.3588899802416563);
  assert.equal(new Rng(0).next(), new Rng(0x9e3779b9).next());
});

test('rng: negative seed is coerced via >>> 0 (seed -1 === seed 0xffffffff)', () => {
  assert.equal(new Rng(-1).next(), 0.8964226141106337);
  assert.equal(new Rng(-1).next(), new Rng(4294967295).next());
});

test('rng: range() is pinned to the underlying stream', () => {
  const rng = new Rng(42);
  assert.deepEqual(
    [rng.range(10, 20), rng.range(10, 20), rng.range(10, 20)],
    [16.011037519201636, 14.482905589975417, 18.5246579349041],
  );
});

test('rng: range() respects bounds, including reversed bounds', () => {
  const rng = new Rng(7);
  for (let i = 0; i < 200; i += 1) {
    const value = rng.range(-5, 5);
    assert.ok(value >= -5 && value < 5, `range(-5,5) out of bounds: ${value}`);
  }
  const reversed = new Rng(7);
  for (let i = 0; i < 200; i += 1) {
    const value = reversed.range(5, -5);
    assert.ok(value > -5 && value <= 5, `range(5,-5) out of bounds: ${value}`);
  }
});

test('rng: range(a, a) always returns a', () => {
  const rng = new Rng(3);
  for (let i = 0; i < 10; i += 1) assert.equal(rng.range(4.5, 4.5), 4.5);
});

test('rng: int() pinned sequence for seed 7 in [1, 6]', () => {
  const rng = new Rng(7);
  assert.deepEqual(
    Array.from({ length: 10 }, () => rng.int(1, 6)),
    [1, 1, 6, 5, 4, 3, 3, 2, 4, 5],
  );
});

test('rng: int() stays within inclusive bounds, incl. negative ranges', () => {
  const rng = new Rng(2024);
  for (let i = 0; i < 500; i += 1) {
    const value = rng.int(-3, 3);
    assert.ok(Number.isInteger(value) && value >= -3 && value <= 3, `int out of bounds: ${value}`);
  }
});

test('rng: int(a, a) always returns a', () => {
  const rng = new Rng(5);
  for (let i = 0; i < 10; i += 1) assert.equal(rng.int(9, 9), 9);
});

test('rng: pick() pinned sequence and membership', () => {
  const rng = new Rng(42);
  assert.deepEqual(
    Array.from({ length: 5 }, () => rng.pick(['a', 'b', 'c'])),
    ['b', 'b', 'c', 'c', 'a'],
  );
  const single = new Rng(1);
  for (let i = 0; i < 10; i += 1) assert.equal(single.pick(['only']), 'only');
});

test('rng: pick([]) returns undefined (current behaviour)', () => {
  assert.equal(new Rng(1).pick([]), undefined);
});

test('rng: chance() pinned sequence, plus 0 and 1 extremes', () => {
  const rng = new Rng(42);
  assert.deepEqual(
    Array.from({ length: 5 }, () => rng.chance(0.5)),
    [false, true, false, false, true],
  );
  const never = new Rng(8);
  for (let i = 0; i < 20; i += 1) assert.equal(never.chance(0), false);
  const always = new Rng(8);
  for (let i = 0; i < 20; i += 1) assert.equal(always.chance(1), true);
});

test('rng: sign() pinned sequence and only ever returns -1 or 1', () => {
  const rng = new Rng(42);
  assert.deepEqual(
    Array.from({ length: 5 }, () => rng.sign()),
    [1, -1, 1, 1, -1],
  );
  const many = new Rng(77);
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) {
    const value = many.sign();
    assert.ok(value === 1 || value === -1, `sign out of range: ${value}`);
    seen.add(value);
  }
  assert.deepEqual([...seen].sort(), [-1, 1]);
});

test('rng: fork(7) from seed 42 is pinned and reproducible', () => {
  const first = new Rng(42).fork(7);
  assert.deepEqual(
    [first.next(), first.next(), first.next()],
    [0.1699718446470797, 0.1515179337002337, 0.3949769374448806],
  );
  const a = new Rng(42).fork(7);
  const b = new Rng(42).fork(7);
  assert.deepEqual(
    Array.from({ length: 5 }, () => a.next()),
    Array.from({ length: 5 }, () => b.next()),
  );
});

test('rng: fork() does not advance the parent stream', () => {
  const parent = new Rng(42);
  parent.fork(7);
  parent.fork(123);
  assert.equal(parent.next(), 0.6011037519201636);
});

test('rng: different fork salts produce different streams', () => {
  assert.notEqual(new Rng(42).fork(7).next(), new Rng(42).fork(8).next());
});

test('hashString: pinned values (FNV-1a over UTF-16 code units)', () => {
  assert.equal(hashString(''), 2166136261);
  assert.equal(hashString('a'), 3826002220);
  assert.equal(hashString('pelagic'), 916129834);
});

test('hashString: deterministic, order-sensitive, unsigned 32-bit', () => {
  assert.equal(hashString('blue-whale'), hashString('blue-whale'));
  assert.notEqual(hashString('ab'), hashString('ba'));
  const value = hashString('pelagic-sanctuary');
  assert.ok(Number.isInteger(value) && value >= 0 && value <= 0xffffffff);
});

test('dailyWorldSeed: integer in [1, 2147483647] and stable within a day', () => {
  const value = dailyWorldSeed();
  assert.ok(Number.isInteger(value));
  assert.ok(value >= 1 && value <= 2147483647, `dailyWorldSeed out of range: ${value}`);
  // Two back-to-back calls use the same UTC day unless midnight falls
  // exactly between them; accepted as a negligible flake risk.
  assert.equal(dailyWorldSeed(), value);
});
