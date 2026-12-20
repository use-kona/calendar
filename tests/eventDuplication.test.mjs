import { afterAll, beforeAll, onTestFinished, test, vi } from 'bun:test';
import assert from 'node:assert/strict';

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

import { EventBlock } from '../src/views/EventBlock.tsx';

beforeAll(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterAll(() => vi.unstubAllGlobals());

const day = '2026-12-10';
const at = (time) => new Date(`${day}T${time}`);
const meeting = {
  id: 'meeting',
  title: 'Meeting',
  recurringEventId: 'series',
  startDateTime: at('09:00'),
  endDateTime: at('10:00'),
};
const lunch = { id: 'lunch', title: 'Lunch', startDateTime: at('12:00'), endDateTime: at('12:30') };
const holiday = { id: 'holiday', title: 'Holiday', startDate: day, endDate: '2026-12-11' };

function gesture(selection = [], options = {}) {
  const calls = [];
  let card;
  renderToString(
    createElement(EventBlock, {
      event: meeting,
      day,
      surface: 'time',
      formatEventTime: () => '',
      selectedEvents: selection,
      selectedEventIds: new Set(selection.map((event) => event.id)),
      onEventsChange: (changes) => calls.push(['move', changes]),
      onEventsDuplicate: (copies) => calls.push(['copy', copies]),
      onSelectedEventIdsChange: (ids) => calls.push(['select', ids]),
      move: { isMoving: () => false, isPreview: () => false, previewGroup() {}, setDrag() {} },
      renderEvent: (_, button) => {
        card = button.props;
        return button;
      },
      ...options,
    }),
  );

  // One pixel per minute. Flush the UI SDK's pending movement on pointer release.
  const view = { requestAnimationFrame, cancelAnimationFrame, setTimeout };
  const doc = Object.assign(new EventTarget(), { defaultView: view });
  const column = {
    dataset: { konaDropDay: day, konaDropSurface: 'time' },
    getBoundingClientRect: () => ({ top: 0, height: 1440 }),
    closest: () => column,
    setAttribute() {},
    removeAttribute() {},
  };
  doc.elementFromPoint = (_, y) => (y < 0 ? null : column);
  const viewport = { ownerDocument: doc, classList: { contains: () => false }, contains: () => true };
  const attributes = new Map();
  const element = {
    ownerDocument: doc,
    closest: () => viewport,
    getBoundingClientRect: () => ({ top: 540 }),
    setPointerCapture() {},
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: (name) => attributes.delete(name),
  };
  const pointer = (type, y, altKey) =>
    Object.assign(new Event(type), {
      pointerId: 1,
      clientX: 10,
      clientY: y,
      altKey,
      isPrimary: true,
      button: 0,
    });
  onTestFinished(() => doc.dispatchEvent(pointer('pointercancel', 550, false)));
  return {
    calls,
    action: () => attributes.get('data-kona-drag-source'),
    press(alt = true) {
      const nativeEvent = pointer('pointerdown', 550, alt);
      card.onPointerDown({ ...nativeEvent, nativeEvent, currentTarget: element });
    },
    click: () => card.onClick({ altKey: true, stopPropagation() {} }),
    move: (alt = true) => doc.dispatchEvent(pointer('pointermove', 610, alt)),
    drop: (alt = true, y = 610) => doc.dispatchEvent(pointer('pointerup', y, alt)),
    key: (type, key, altKey) => doc.dispatchEvent(Object.assign(new Event(type), { key, altKey })),
  };
}

test('Alt-click toggles selection while Alt-drag copies only the grabbed unselected occurrence', () => {
  const drag = gesture([lunch]);
  drag.press();
  drag.drop(true, 550);
  drag.click();
  assert.deepEqual(drag.calls, [['select', new Set(['lunch', 'meeting'])]]);
  drag.press();
  drag.move();
  drag.drop();
  assert.deepEqual(drag.calls[1], [
    'copy',
    [{ event: meeting, dates: { startDateTime: at('10:00'), endDateTime: at('11:00') } }],
  ]);
  assert.equal(drag.calls.length, 2);
});

test('Alt at drop copies the selection once, including stationary all-day members', () => {
  const drag = gesture([lunch, holiday, meeting]);
  drag.press(false);
  drag.move(false);
  assert.equal(drag.action(), 'move');
  drag.key('keydown', 'Alt', true);
  assert.equal(drag.action(), 'copy');
  drag.drop();
  assert.deepEqual(drag.calls, [
    [
      'copy',
      [
        { event: meeting, dates: { startDateTime: at('10:00'), endDateTime: at('11:00') } },
        { event: lunch, dates: { startDateTime: at('13:00'), endDateTime: at('13:30') } },
        { event: holiday, dates: { startDate: day, endDate: '2026-12-11' } },
      ],
    ],
  ]);
  drag.key('keydown', 'Alt', true);
  assert.equal(drag.action(), undefined);
});

test('releasing Alt before drop restores the move gesture', () => {
  const drag = gesture();
  drag.press();
  drag.move();
  drag.key('keyup', 'Alt', false);
  assert.equal(drag.action(), 'move');
  drag.drop(false);
  assert.deepEqual(
    drag.calls.map(([action]) => action),
    ['move'],
  );
});

test('Escape, invalid drops and protected selections never persist copies or moves', () => {
  const drag = gesture();
  drag.press();
  drag.move();
  drag.key('keydown', 'Escape', true);
  drag.drop();
  drag.press();
  drag.move();
  drag.drop(true, -10);
  assert.deepEqual(drag.calls, []);

  const blocked = gesture([meeting, { ...lunch, permissions: { canModify: false } }]);
  blocked.press();
  blocked.move();
  blocked.drop();
  assert.deepEqual(blocked.calls, []);
});

test('copying can be enabled independently of editing', () => {
  const drag = gesture([], { onEventsChange: undefined });
  drag.press();
  drag.move();
  drag.drop(true, 550);
  assert.deepEqual(drag.calls, [
    ['copy', [{ event: meeting, dates: { startDateTime: at('09:00'), endDateTime: at('10:00') } }]],
  ]);
});
