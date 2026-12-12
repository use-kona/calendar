import assert from 'node:assert/strict';
import { test } from 'node:test';
import { server } from './calendarServer.mjs';

const { bindRangeDrag } = await server.ssrLoadModule('/src/views/bindRangeDrag.ts');

function gesture(t, pointerType = 'touch') {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const doc = Object.assign(new EventTarget(), {
    defaultView: Object.assign(new EventTarget(), {
      requestAnimationFrame: () => 1,
      setTimeout,
    }),
  });
  const viewport = Object.assign(new EventTarget(), { ownerDocument: doc, setPointerCapture() {} });
  const pointer = (type, x = 20) =>
    Object.assign(new Event(type), { pointerId: 1, pointerType, clientX: x, clientY: 10, buttons: 1 });
  const log = [];
  const stop = bindRangeDrag(viewport, pointer('pointerdown'), {
    onStart: () => log.push('preview'),
    onMove: ({ x }) => log.push(['move', x]),
    onEnd: (event, canceled) => log.push(canceled ? 'cancel' : ['create', event.clientX]),
  });
  return {
    log,
    stop,
    pan: () => viewport.dispatchEvent(new Event('touchmove', { cancelable: true })),
    send: (type, x) => doc.dispatchEvent(pointer(type, x)),
    hold: () => t.mock.timers.tick(450),
  };
}

test('holding previews one slot and releasing ignores small finger movements', (t) => {
  const { log, pan, send } = gesture(t);
  t.mock.timers.tick(449);
  send('pointermove', 23);
  assert.deepEqual(log, []);
  t.mock.timers.tick(1);
  assert.deepEqual(log, ['preview']);
  assert.equal(pan(), false);
  send('pointerup', 23);
  assert.deepEqual(log, ['preview', ['create', 20]]);
  assert.equal(pan(), true);
});

test('swipes leave scrolling available and cancel the hold timer', (t) => {
  const { log, send, hold, pan } = gesture(t);
  assert.equal(pan(), true);
  send('pointermove', 34);
  hold();
  send('pointerup', 34);
  assert.deepEqual(log, ['cancel']);
  assert.equal(pan(), true);
});

test('lifting before the hold ends never starts a selection', (t) => {
  const { log, send, hold } = gesture(t);
  send('pointerup');
  hold();
  assert.deepEqual(log, ['cancel']);
});

test('a drag after the hold extends the selection to the release point', (t) => {
  const { log, send, hold } = gesture(t);
  hold();
  send('pointermove', 45);
  send('pointerup', 47);
  assert.deepEqual(log, ['preview', ['move', 45], ['create', 47]]);
});

for (const type of ['pointercancel', 'pointerdown']) {
  test(`${type} during a hold cancels the preview and restores scrolling`, (t) => {
    const { log, send, hold, pan } = gesture(t);
    hold();
    send(type);
    send('pointerup');
    assert.deepEqual(log, ['preview', 'cancel']);
    assert.equal(pan(), true);
  });
}

test('disposing a pending hold removes the timer and listeners', (t) => {
  const { log, send, hold, stop } = gesture(t);
  stop();
  hold();
  send('pointerup');
  assert.deepEqual(log, []);
});

test('mouse drags still begin on movement without waiting for a hold', (t) => {
  const { log, send } = gesture(t, 'mouse');
  send('pointermove', 24);
  send('pointerup', 24);
  assert.deepEqual(log, ['preview', ['move', 24], ['create', 24]]);
});
