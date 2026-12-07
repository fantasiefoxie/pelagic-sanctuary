import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBuild } from './build-loader.mjs';

// src/core/keymap.ts touches localStorage at import time, but only inside
// try/catch blocks, so it is importable in Node. We install a fake
// localStorage BEFORE importing it, which also lets us exercise the
// persistence path (bindKey -> setItem, import -> getItem) without a DOM.
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};

const {
  getKeyMap, isBound, bindKey, keyLabel, actionLabels,
} = await loadBuild('core/keymap.mjs');

const EXPECTED_DEFAULTS = {
  boost: ['ShiftLeft', 'ShiftRight'],
  eat: ['KeyE'],
  ability: ['KeyQ'],
  bond: ['KeyR'],
  calm: ['KeyT'],
  photo: ['KeyF'],
  guide: ['KeyM'],
  pause: ['KeyP'],
};
const EXPECTED_ACTIONS = Object.keys(EXPECTED_DEFAULTS).sort();

test('keymap: defaults shape matches the shipped defaults', () => {
  assert.deepEqual(getKeyMap(), EXPECTED_DEFAULTS);
});

test('keymap: actionLabels covers exactly the eight game actions', () => {
  assert.deepEqual(Object.keys(actionLabels).sort(), EXPECTED_ACTIONS);
  assert.equal(actionLabels.boost, 'Burst swim');
  assert.equal(actionLabels.eat, 'Eat');
  assert.equal(actionLabels.photo, 'Photograph');
  assert.equal(actionLabels.pause, 'Pause');
});

test('keymap: isBound reflects the defaults', () => {
  assert.equal(isBound('eat', 'KeyE'), true);
  assert.equal(isBound('eat', 'KeyQ'), false);
  assert.equal(isBound('boost', 'ShiftLeft'), true);
  assert.equal(isBound('boost', 'ShiftRight'), true);
  assert.equal(isBound('pause', 'KeyP'), true);
});

test('keymap: getKeyMap returns the live internal object (current behaviour)', () => {
  assert.strictEqual(getKeyMap(), getKeyMap());
});

test('keymap: bindKey replaces the binding and persists it to localStorage', () => {
  try {
    bindKey('eat', 'KeyQ');
    assert.deepEqual(getKeyMap().eat, ['KeyQ']);
    assert.equal(isBound('eat', 'KeyQ'), true);
    assert.equal(isBound('eat', 'KeyE'), false);
    const persisted = JSON.parse(store.get('pelagic-keys'));
    assert.deepEqual(persisted.eat, ['KeyQ']);
    // Other actions are persisted unchanged alongside the edit.
    assert.deepEqual(persisted.photo, ['KeyF']);
  } finally {
    // No unbind API exists in keymap.ts (bindKey is replace-only);
    // restore the default binding so later tests see shipped defaults.
    bindKey('eat', 'KeyE');
  }
  assert.deepEqual(getKeyMap().eat, ['KeyE']);
});

test('keymap: import loads saved bindings, ignoring empty arrays (fresh module instance)', async () => {
  store.set('pelagic-keys', JSON.stringify({
    eat: ['KeyX'],
    boost: [], // empty: import keeps the default instead
    pause: ['Escape'],
    bogusAction: ['KeyZ'], // not a GameAction: ignored on import
  }));
  try {
    // A query suffix gives a distinct ESM module instance, so the
    // import-time localStorage read runs again against the seeded store.
    const saved = await loadBuild('core/keymap.mjs', '?saved-bindings');
    assert.deepEqual(saved.getKeyMap().eat, ['KeyX']);
    assert.deepEqual(saved.getKeyMap().boost, ['ShiftLeft', 'ShiftRight']);
    assert.deepEqual(saved.getKeyMap().pause, ['Escape']);
    assert.deepEqual(saved.getKeyMap().photo, ['KeyF']);
    assert.equal('bogusAction' in saved.getKeyMap(), false);
  } finally {
    store.delete('pelagic-keys');
  }
});

test('keyLabel: letter and digit codes', () => {
  assert.equal(keyLabel('KeyE'), 'E');
  assert.equal(keyLabel('KeyW'), 'W');
  assert.equal(keyLabel('Digit1'), '1');
  assert.equal(keyLabel('Digit9'), '9');
});

test('keyLabel: special keys', () => {
  assert.equal(keyLabel('Space'), 'Space');
  assert.equal(keyLabel('ShiftLeft'), 'Shift');
  assert.equal(keyLabel('ShiftRight'), 'Shift');
  assert.equal(keyLabel('Escape'), 'Esc');
});

test('keyLabel: arrow keys become arrow glyphs', () => {
  assert.equal(keyLabel('ArrowUp'), '↑');
  assert.equal(keyLabel('ArrowDown'), '↓');
  assert.equal(keyLabel('ArrowLeft'), '←');
  assert.equal(keyLabel('ArrowRight'), '→');
});

test('keyLabel: unknown codes fall back to the raw code (current behaviour)', () => {
  assert.equal(keyLabel('F1'), 'F1');
  assert.equal(keyLabel('Enter'), 'Enter');
  assert.equal(keyLabel('ArrowFoo'), 'ArrowFoo');
});
