import assert from 'node:assert/strict';
import { test } from 'node:test';
import { server } from './calendarServer.mjs';

const { createEventMoves, createTrackLayout } = await server.ssrLoadModule(
  '/src/views/useEventMovePreview.ts',
);

function slot(day, hour) {
  const startDateTime = new Date(2026, 11, day, hour);
  return { startDateTime, endDateTime: new Date(2026, 11, day, hour + 1) };
}

const meeting = { id: 'meeting', title: 'Meeting', ...slot(14, 9) };
const allDay = { id: 'trip', title: 'Trip', startDate: '2026-12-14', endDate: '2026-12-15' };

function column(moves, day) {
  const start = new Date(2026, 11, day);
  const end = new Date(2026, 11, day + 1);
  return moves.forTrack(
    (event) => 'startDateTime' in event && event.startDateTime < end && event.endDateTime > start,
  );
}

const allDayTrack = (moves) => moves.forTrack((event) => 'startDate' in event);

test('only source and destination tracks change snapshots, including when leaving a day', () => {
  const moves = createEventMoves();
  const idle = column(moves, 14);
  idle.setDrag('move', [meeting]);
  idle.previewGroup(meeting, [meeting], slot(15, 10));

  const source = column(moves, 14);
  const destination = column(moves, 15);
  assert.ok(source.isMoving(meeting));
  assert.ok(destination.isPreview(destination.preview.get(meeting.id)));
  assert.equal(column(moves, 16), idle);
  assert.equal(allDayTrack(moves), idle);

  idle.previewGroup(meeting, [meeting], slot(15, 11));
  assert.equal(column(moves, 14), source);
  assert.notEqual(column(moves, 15), destination);
  idle.previewGroup(meeting, [meeting], slot(16, 11));
  assert.equal(column(moves, 15), idle);
  assert.notEqual(column(moves, 16), idle);

  idle.previewGroup(meeting, [meeting]);
  assert.equal(column(moves, 16), idle);
  assert.ok(column(moves, 14).isMoving(meeting));
  idle.setDrag(undefined, [meeting]);
  assert.equal(column(moves, 14), idle);
});

test('group previews follow conversion, midnight boundaries, and Alt changes', () => {
  const moves = createEventMoves();
  const group = [meeting, allDay];
  const idle = column(moves, 14);
  idle.setDrag('move', group);
  idle.previewGroup(meeting, group, slot(15, 23));
  assert.notEqual(allDayTrack(moves), idle);
  assert.equal(column(moves, 16), idle);

  idle.previewGroup(meeting, group, { ...slot(15, 23), endDateTime: slot(16, 0).endDateTime });
  assert.notEqual(column(moves, 16), idle);
  idle.setDrag('copy', group);
  assert.equal(column(moves, 14).isMoving(meeting), false);
  assert.ok(allDayTrack(moves).copying);

  idle.previewGroup(meeting, group, allDay);
  assert.equal(column(moves, 15), idle);
  assert.equal(column(moves, 16), idle);
  assert.equal(allDayTrack(moves).preview.size, 2);
  idle.setDrag('move', group);
  assert.ok(allDayTrack(moves).isMoving(allDay));
});

test('the preview keeps its input order for equal spans, ahead of its own captured source', () => {
  const { idle, getSnapshot } = createEventMoves();
  const earlier = { ...meeting, id: 'earlier' };
  const later = { ...meeting, id: 'later' };
  const events = [earlier, meeting, later];
  const layout = createTrackLayout(events);
  idle.setDrag('copy', [meeting]);
  idle.previewGroup(meeting, [meeting], meeting);

  const { preview } = getSnapshot();
  const copy = preview.get(meeting.id);
  assert.notEqual(copy, meeting);
  assert.deepEqual(layout(events, preview), [earlier, copy, meeting, later]);
  assert.deepEqual(layout([earlier, later], preview), [earlier, copy, later]);
  assert.equal(layout(events, undefined), events);
});

test('moving within a day keeps the identity of stationary all-day group members', () => {
  const moves = createEventMoves();
  const group = [meeting, allDay];
  moves.idle.setDrag('move', group);
  moves.idle.previewGroup(meeting, group, slot(15, 10));
  const first = allDayTrack(moves).preview.get(allDay.id);
  moves.idle.previewGroup(meeting, group, slot(15, 11));
  assert.equal(allDayTrack(moves).preview.get(allDay.id), first);
});
