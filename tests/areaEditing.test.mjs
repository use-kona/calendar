import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { server } from './calendarServer.mjs';

const { TimeColumn } = await server.ssrLoadModule('/src/views/TimeColumn.tsx');
const { createEventMoves, createTrackLayout } = await server.ssrLoadModule('/src/views/useEventMovePreview.ts');
const day = '2026-12-09';
const area = {
  id: 'focus',
  title: 'Focus',
  color: '#548af4',
  startDateTime: new Date(day + 'T09:00'),
  endDateTime: new Date(day + 'T10:00'),
};

function renderColumn(options = {}) {
  const moves = createEventMoves();
  const stripes = [];
  const selected = [];
  const changes = [];
  const html = renderToString(
    createElement(TimeColumn, {
      column: { day, events: [], item: { key: day, size: 200 }, left: 0, tabbable: true },
      cards: {
        moves,
        layout: createTrackLayout([]),
        cardProps: { move: moves.idle, formatEventTime: () => '09:00 - 10:00' },
      },
      areas: [area],
      areaFormat: new Intl.DateTimeFormat('en'),
      timeHours: { startMinute: 480, endMinute: 1200 },
      creationMode: 'area',
      onAreaSelect: (item, anchor) => selected.push({ item, anchor }),
      onAreaChange: (change) => changes.push(change),
      renderArea(item, stripe) {
        stripes.push({ item, ...stripe.props });
        return stripe;
      },
      ...options,
    }),
  );
  return { html, stripes, selected, changes };
}

function key(key, modifiers = {}) {
  return {
    key,
    currentTarget: { closest: () => null },
    preventDefault() {},
    stopPropagation() {},
    ...modifiers,
  };
}

test('editing is opt-in and limited to area mode', () => {
  for (const options of [{ creationMode: 'event' }, { onAreaSelect: undefined, onAreaChange: undefined }]) {
    const {
      html,
      stripes: [stripe],
      changes,
    } = renderColumn(options);
    assert.doesNotMatch(html, /data-kona-resize-edge|data-draggable|data-kona-area-editable/);
    assert.equal(stripe.onClick, undefined);
    stripe.onKeyDown(key('ArrowDown', { shiftKey: true }));
    assert.deepEqual(changes, []);
  }
});

test('click, Enter and Space activate the saved area with its anchor independently of dragging', () => {
  const {
    html,
    stripes: [stripe],
    selected,
  } = renderColumn({ onAreaChange: undefined });
  assert.match(html, /role="button"/);
  assert.doesNotMatch(html, /data-kona-resize-edge/);
  const anchor = {};
  stripe.onClick({ currentTarget: anchor, stopPropagation() {} });
  stripe.onKeyDown(key('Enter', { currentTarget: anchor }));
  stripe.onKeyDown(key(' ', { currentTarget: anchor }));
  stripe.onKeyDown(key('Enter', { currentTarget: anchor, repeat: true }));
  assert.deepEqual(selected, Array(3).fill({ item: area, anchor }));
});

test('keyboard resizing reports one changed edge and leaves the supplied area intact', () => {
  const {
    stripes: [stripe],
    changes,
  } = renderColumn({ onAreaSelect: undefined });
  stripe.onKeyDown(key('ArrowDown', { shiftKey: true }));
  stripe.onKeyDown(key('ArrowUp', { shiftKey: true, altKey: true }));
  assert.deepEqual(changes, [
    { area, dates: { startDateTime: area.startDateTime, endDateTime: new Date(day + 'T10:15') } },
    { area, dates: { startDateTime: new Date(day + 'T08:45'), endDateTime: area.endDateTime } },
  ]);
});

test('clipped edges and multi-day continuations have no resize handle or keyboard resize', () => {
  const clipped = { ...area, startDateTime: new Date(day + 'T07:30') };
  const overnight = { ...area, endDateTime: new Date('2026-12-10T09:00') };
  for (const [item, edge] of [
    [clipped, 'start'],
    [overnight, 'end'],
  ]) {
    const {
      html,
      stripes: [stripe],
      changes,
    } = renderColumn({ areas: [item] });
    assert.doesNotMatch(html, new RegExp(`data-kona-resize-edge="${edge}"`));
    assert.equal(html.match(/data-kona-resize-edge/g).length, 1);
    stripe.onKeyDown(key('ArrowDown', { shiftKey: true, altKey: edge === 'start' }));
    assert.deepEqual(changes, []);
  }
});

test('the preview replaces the source lane and custom renderers see the proposed dates', () => {
  const areaPreview = { ...area, endDateTime: new Date(day + 'T10:30') };
  const {
    html,
    stripes: [source, preview],
  } = renderColumn({ areaPreview });
  assert.match(html, /--kona-area-lanes:1/);
  assert.equal(source.hidden, true);
  assert.equal(preview.inert, true);
  assert.equal(preview.item, areaPreview);
});
