import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBuild } from './build-loader.mjs';

const {
  StringArraySchema, KeyMapSchema, ProgressSchema, ProfileSchema, JournalSchema,
} = await loadBuild('core/validation.mjs');

test('StringArraySchema: accepts arrays of strings, incl. empty', () => {
  assert.equal(StringArraySchema.safeParse([]).success, true);
  assert.deepEqual(StringArraySchema.safeParse(['a', 'b']).data, ['a', 'b']);
});

test('StringArraySchema: rejects non-arrays and non-string elements', () => {
  assert.equal(StringArraySchema.safeParse('a').success, false);
  assert.equal(StringArraySchema.safeParse(['a', 1]).success, false);
  assert.equal(StringArraySchema.safeParse([null]).success, false);
  assert.equal(StringArraySchema.safeParse(null).success, false);
});

test('KeyMapSchema: accepts a record of string arrays', () => {
  const parsed = KeyMapSchema.safeParse({ eat: ['KeyE'], boost: ['ShiftLeft', 'ShiftRight'] });
  assert.equal(parsed.success, true);
  assert.deepEqual(parsed.data, { eat: ['KeyE'], boost: ['ShiftLeft', 'ShiftRight'] });
  assert.equal(KeyMapSchema.safeParse({}).success, true);
});

test('KeyMapSchema: rejects non-array values and non-string codes', () => {
  assert.equal(KeyMapSchema.safeParse({ eat: 'KeyE' }).success, false);
  assert.equal(KeyMapSchema.safeParse({ eat: [1] }).success, false);
  assert.equal(KeyMapSchema.safeParse(null).success, false);
  assert.equal(KeyMapSchema.safeParse(['KeyE']).success, false);
});

test('ProgressSchema: accepts a well-formed progress record', () => {
  const fixture = { id: 'great-white-shark', growth: 0.5, growthLevel: 2, xp: 120, updated: 1733000000000 };
  const parsed = ProgressSchema.safeParse(fixture);
  assert.equal(parsed.success, true);
  assert.deepEqual(parsed.data, fixture);
});

test('ProgressSchema: rejects missing fields and wrong types', () => {
  const fixture = { id: 'orca', growth: 0, growthLevel: 1, xp: 0, updated: 0 };
  for (const missing of Object.keys(fixture)) {
    const broken = { ...fixture };
    delete broken[missing];
    assert.equal(ProgressSchema.safeParse(broken).success, false, `should reject missing ${missing}`);
  }
  assert.equal(ProgressSchema.safeParse({ ...fixture, id: 7 }).success, false);
  assert.equal(ProgressSchema.safeParse({ ...fixture, xp: 'lots' }).success, false);
  assert.equal(ProgressSchema.safeParse({ ...fixture, growth: NaN }).success, false);
  assert.equal(ProgressSchema.safeParse(null).success, false);
  assert.equal(ProgressSchema.safeParse('orca').success, false);
});

test('ProgressSchema: extra keys are stripped, not rejected (current behaviour)', () => {
  const parsed = ProgressSchema.safeParse({
    id: 'orca', growth: 0, growthLevel: 1, xp: 0, updated: 0, hacked: true,
  });
  assert.equal(parsed.success, true);
  assert.equal('hacked' in parsed.data, false);
});

test('ProgressSchema: empty-string id is accepted (z.string() only, current behaviour)', () => {
  assert.equal(
    ProgressSchema.safeParse({ id: '', growth: 0, growthLevel: 0, xp: 0, updated: 0 }).success,
    true,
  );
});

test('ProfileSchema: accepts a well-formed profile record', () => {
  const fixture = { id: 'player-1', xp: 42, updated: 1733000000000 };
  const parsed = ProfileSchema.safeParse(fixture);
  assert.equal(parsed.success, true);
  assert.deepEqual(parsed.data, fixture);
});

test('ProfileSchema: rejects missing fields, wrong types and NaN', () => {
  assert.equal(ProfileSchema.safeParse({ id: 'player-1', xp: 42 }).success, false);
  assert.equal(ProfileSchema.safeParse({ xp: 42, updated: 0 }).success, false);
  assert.equal(ProfileSchema.safeParse({ id: 'player-1', xp: NaN, updated: 0 }).success, false);
  assert.equal(ProfileSchema.safeParse({ id: 42, xp: 42, updated: 0 }).success, false);
  assert.equal(ProfileSchema.safeParse(undefined).success, false);
});

test('ProfileSchema: extra keys are stripped (current behaviour)', () => {
  const parsed = ProfileSchema.safeParse({ id: 'p', xp: 1, updated: 2, admin: true });
  assert.equal(parsed.success, true);
  assert.deepEqual(Object.keys(parsed.data).sort(), ['id', 'updated', 'xp']);
});

test('JournalSchema: accepts a well-formed journal record', () => {
  const fixture = { meals: 3, bonds: 1, photographs: 2, deepest: 850, minutes: 45 };
  const parsed = JournalSchema.safeParse(fixture);
  assert.equal(parsed.success, true);
  assert.deepEqual(parsed.data, fixture);
});

test('JournalSchema: rejects missing fields and wrong types', () => {
  const fixture = { meals: 0, bonds: 0, photographs: 0, deepest: 0, minutes: 0 };
  for (const missing of Object.keys(fixture)) {
    const broken = { ...fixture };
    delete broken[missing];
    assert.equal(JournalSchema.safeParse(broken).success, false, `should reject missing ${missing}`);
  }
  assert.equal(JournalSchema.safeParse({ ...fixture, meals: '3' }).success, false);
  assert.equal(JournalSchema.safeParse({ ...fixture, deepest: NaN }).success, false);
  assert.equal(JournalSchema.safeParse(null).success, false);
  assert.equal(JournalSchema.safeParse([]).success, false);
});

test('JournalSchema: zero and negative numbers are accepted (unconstrained z.number(), current behaviour)', () => {
  assert.equal(
    JournalSchema.safeParse({ meals: 0, bonds: 0, photographs: 0, deepest: 0, minutes: 0 }).success,
    true,
  );
  assert.equal(
    JournalSchema.safeParse({ meals: -1, bonds: 0, photographs: 0, deepest: -50, minutes: 0 }).success,
    true,
  );
});
