import assert from 'node:assert/strict';
import test from 'node:test';
import { createActionState, createKeyboardInput } from '../src/input/index.ts';

const neutral = { moveUp: false, moveDown: false, moveLeft: false, moveRight: false, sprint: false };
class TrackedTarget extends EventTarget {
  listeners = new Map();
  addEventListener(type, callback, options) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(callback);
    super.addEventListener(type, callback, options);
  }
  removeEventListener(type, callback, options) {
    this.listeners.get(type)?.delete(callback);
    if (this.listeners.get(type)?.size === 0) this.listeners.delete(type);
    super.removeEventListener(type, callback, options);
  }
}
function fixture(bindings, suspended) {
  const target = new TrackedTarget();
  const page = new TrackedTarget();
  page.hidden = false;
  const input = createKeyboardInput(target, page, bindings, suspended);
  const key = (type, code, extra = {}) => {
    const event = new Event(type, { cancelable: true });
    const { defaultPrevented, ...properties } = extra;
    Object.assign(event, { code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, isComposing: false }, properties);
    if (defaultPrevented) event.preventDefault();
    target.dispatchEvent(event);
    return event;
  };
  return { target, page, input, key };
}

test('logical actions are device independent, immutable snapshots and non-consuming reads', () => {
  const state = createActionState();
  const initial = state.getSnapshot();
  state.setPressed('moveUp', true);
  state.setPressed('moveRight', true);
  const snapshot = state.getSnapshot();
  assert.deepEqual(snapshot, { ...neutral, moveUp: true, moveRight: true });
  for (let poll = 0; poll < 120; poll += 1) assert.deepEqual(state.getSnapshot(), snapshot);
  assert.deepEqual(initial, neutral);
  assert.throws(() => { snapshot.moveUp = false; }, TypeError);
  state.setPressed('moveUp', false);
  assert.deepEqual(state.getSnapshot(), { ...neutral, moveRight: true });
  state.reset();
  assert.deepEqual(state.getSnapshot(), neutral);
});

test('WASD uses physical codes and supports simultaneous/opposing holds and repeats', () => {
  const { input, key } = fixture();
  try {
    assert.equal(key('keydown', 'KeyW', { key: 'z' }).defaultPrevented, true);
    key('keydown', 'KeyD');
    key('keydown', 'KeyS');
    key('keydown', 'KeyW', { repeat: true });
    assert.deepEqual(input.getSnapshot(), { ...neutral, moveUp: true, moveRight: true, moveDown: true });
    assert.equal(key('keyup', 'KeyW').defaultPrevented, true);
    assert.deepEqual(input.getSnapshot(), { ...neutral, moveRight: true, moveDown: true });
    assert.equal(key('keydown', 'Space').defaultPrevented, false);
    key('keyup', 'KeyD');
    key('keyup', 'KeyS');
    assert.deepEqual(input.getSnapshot(), neutral);
  } finally { input.dispose(); }
});

test('configurable aliases retain the action until every bound key releases', () => {
  const bindings = { KeyW: 'moveUp', ArrowUp: 'moveUp' };
  const { input, key } = fixture(bindings);
  try {
    bindings.KeyW = 'moveDown';
    key('keydown', 'KeyW');
    key('keydown', 'ArrowUp');
    key('keyup', 'KeyW');
    assert.equal(input.getSnapshot().moveUp, true);
    assert.equal(input.getSnapshot().moveDown, false);
    key('keyup', 'ArrowUp');
    assert.deepEqual(input.getSnapshot(), neutral);
  } finally { input.dispose(); }
});

test('browser shortcuts, composition and pre-handled events clear actions without cancellation', () => {
  const { input, key } = fixture();
  try {
    for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }]) {
      key('keydown', 'KeyW');
      assert.equal(key('keydown', 'KeyD', extra).defaultPrevented, false);
      assert.deepEqual(input.getSnapshot(), neutral);
      key('keydown', 'KeyW', { repeat: true });
      assert.deepEqual(input.getSnapshot(), neutral);
    }
    key('keydown', 'KeyW');
    key('keydown', 'KeyD', { defaultPrevented: true });
    assert.deepEqual(input.getSnapshot(), neutral);
  } finally { input.dispose(); }
});

test('editable event paths clear held actions and keyup still releases outside gameplay', () => {
  const { target, page, input, key } = fixture();
  const editor = { closest: () => ({}) };
  try {
    key('keydown', 'KeyW');
    const focus = new Event('focusin');
    focus.composedPath = () => [editor, page];
    page.dispatchEvent(focus);
    assert.deepEqual(input.getSnapshot(), neutral);
    assert.equal(key('keydown', 'KeyD', { composedPath: () => [editor, target] }).defaultPrevented, false);
    assert.deepEqual(input.getSnapshot(), neutral);
    key('keydown', 'KeyW');
    assert.equal(key('keyup', 'KeyW', { composedPath: () => [editor] }).defaultPrevented, false);
    assert.deepEqual(input.getSnapshot(), neutral);
  } finally { input.dispose(); }
});

test('blur, pagehide, hidden visibility and composition reset without repeat reactivation', () => {
  const { target, page, input, key } = fixture();
  try {
    for (const [source, type] of [[target, 'blur'], [target, 'pagehide'], [page, 'compositionstart']]) {
      key('keydown', 'KeyW');
      source.dispatchEvent(new Event(type));
      assert.deepEqual(input.getSnapshot(), neutral);
      key('keydown', 'KeyW', { repeat: true });
      assert.deepEqual(input.getSnapshot(), neutral);
    }
    key('keydown', 'KeyW');
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    assert.deepEqual(input.getSnapshot(), neutral);
    assert.equal(key('keydown', 'KeyD').defaultPrevented, false);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    assert.deepEqual(input.getSnapshot(), neutral);
  } finally { input.dispose(); }
});

test('disposal removes listeners, clears holds and allows a clean replacement', () => {
  const { target, page, input, key } = fixture();
  assert.equal(target.listeners.size, 4);
  assert.equal(page.listeners.size, 3);
  key('keydown', 'KeyW');
  input.dispose();
  input.dispose();
  assert.equal(target.listeners.size, 0);
  assert.equal(page.listeners.size, 0);
  assert.deepEqual(input.getSnapshot(), neutral);
  assert.equal(key('keydown', 'KeyD').defaultPrevented, false);
  const replacement = createKeyboardInput(target, page);
  try {
    assert.deepEqual(replacement.getSnapshot(), neutral);
    key('keydown', 'KeyD');
    assert.equal(replacement.getSnapshot().moveRight, true);
    assert.deepEqual(input.getSnapshot(), neutral);
  } finally { replacement.dispose(); }
  assert.equal(target.listeners.size, 0);
  assert.equal(page.listeners.size, 0);
});

test('either Shift holds sprint and opening a modal resets and suspends input', () => {
  const { target, page, input, key } = fixture();
  try {
    key('keydown', 'ShiftLeft');
    key('keydown', 'ShiftRight');
    key('keyup', 'ShiftLeft');
    assert.equal(input.getSnapshot().sprint, true);
    key('keyup', 'ShiftRight');
    assert.equal(input.getSnapshot().sprint, false);
  } finally { input.dispose(); }

  let suspended = false;
  const next = createKeyboardInput(target, page, undefined, () => suspended);
  try {
    key('keydown', 'KeyW');
    key('keydown', 'ShiftLeft');
    assert.deepEqual(next.getSnapshot(), { ...neutral, moveUp: true, sprint: true });
    next.reset();
    suspended = true;
    key('keydown', 'KeyW');
    key('keydown', 'KeyE');
    assert.deepEqual(next.getSnapshot(), neutral);
    assert.equal(next.takeInteract(), false);
    suspended = false;
    key('keydown', 'KeyW', { repeat: true });
    assert.deepEqual(next.getSnapshot(), neutral);
  } finally { next.dispose(); }
});

test('Camera arrows are independent of WASD, cancel each other and clear on blur', () => {
  const { target, input, key } = fixture();
  try {
    assert.equal(key('keydown', 'ArrowRight').defaultPrevented, true);
    assert.deepEqual(input.getSnapshot(), neutral);
    assert.equal(input.cameraOrbit(), 1);
    key('keydown', 'ArrowLeft');
    assert.equal(input.cameraOrbit(), 0);
    key('keyup', 'ArrowRight');
    assert.equal(input.cameraOrbit(), -1);
    target.dispatchEvent(new Event('blur'));
    assert.equal(input.cameraOrbit(), 0);
  } finally { input.dispose(); }
});

test('Close camera is held independently and clears on release, blur and modified input', () => {
  const { target, input, key } = fixture();
  try {
    assert.equal(key('keydown', 'KeyZ').defaultPrevented, true);
    assert.equal(input.cameraCloseHeld(), true);
    assert.deepEqual(input.getSnapshot(), neutral);
    key('keyup', 'KeyZ');
    assert.equal(input.cameraCloseHeld(), false);
    key('keydown', 'KeyZ', { ctrlKey: true });
    assert.equal(input.cameraCloseHeld(), false);
    key('keydown', 'KeyZ');
    target.dispatchEvent(new Event('blur'));
    key('keydown', 'KeyZ', { repeat: true });
    assert.equal(input.cameraCloseHeld(), false);
  } finally { input.dispose(); }
});

test('suspended input queues nothing and repeats cannot reactivate after resume', () => {
  let suspended = false;
  const { input, key } = fixture(undefined, () => suspended);
  try {
    key('keydown', 'KeyW');
    assert.equal(input.getSnapshot().moveUp, true);
    // Owner releases on modal open; while suspended, fresh presses and
    // the interact key queue nothing.
    input.reset();
    suspended = true;
    key('keydown', 'KeyW');
    key('keydown', 'KeyE');
    assert.deepEqual(input.getSnapshot(), neutral);
    assert.equal(input.takeInteract(), false);
    // Resume: the still-held key's repeats must not reactivate it.
    suspended = false;
    input.reset();
    key('keydown', 'KeyW', { repeat: true });
    assert.deepEqual(input.getSnapshot(), neutral);
    key('keyup', 'KeyW');
    key('keydown', 'KeyW');
    assert.equal(input.getSnapshot().moveUp, true, 'fresh press works again');
  } finally { input.dispose(); }
});
