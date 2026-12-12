import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { server } from './calendarServer.mjs';

const {
  googleCalendarEventPermissions,
  canChangeEvents,
  canDeleteEvents,
  eventDeletionAction,
  permittedRecurrenceScopes,
} = await server.ssrLoadModule('/src/eventPermissions.ts');
const { EventBlock } = await server.ssrLoadModule('/src/views/EventBlock.tsx');

const own = googleCalendarEventPermissions({ accessRole: 'owner', event: { organizer: { self: true } } });
const guest = googleCalendarEventPermissions({
  accessRole: 'owner',
  event: { organizer: { self: false }, attendees: [{ self: true }] },
});
const readOnly = googleCalendarEventPermissions({
  accessRole: 'reader',
  event: { organizer: { self: true } },
});
const all = { canModify: true, canDelete: true, canRemove: false, canRespond: false };
const none = { canModify: false, canDelete: false, canRemove: false, canRespond: false };
const event = (id, permissions = own) => ({
  id,
  title: id,
  startDate: '2026-12-10',
  endDate: '2026-12-11',
  permissions,
});

test('calendar owners and delegated writers may edit the organizer copy', () => {
  assert.deepEqual(own, all);
  assert.deepEqual(
    googleCalendarEventPermissions({ accessRole: 'writer', event: { organizer: { self: true } } }),
    all,
  );
});

test('owning an attendee calendar does not grant permission to reschedule an invitation', () => {
  assert.deepEqual(guest, { ...none, canRemove: true, canRespond: true });
  assert.equal(eventDeletionAction(event('invitation', guest)), 'remove');
});

test('Modify event permits guest changes but does not permit cancelling for everyone', () => {
  const permissions = googleCalendarEventPermissions({
    accessRole: 'owner',
    event: { attendees: [{ self: true }], guestsCanModify: true },
  });
  assert.deepEqual(permissions, { canModify: true, canDelete: false, canRemove: true, canRespond: true });
});

test('guest modification rights do not grant writes to a read-only calendar', () => {
  for (const accessRole of ['none', 'freeBusyReader', 'reader']) {
    assert.deepEqual(
      googleCalendarEventPermissions({
        accessRole,
        event: { organizer: { self: true }, attendees: [{ self: true }], guestsCanModify: true },
      }),
      none,
    );
  }
});

test('guestsCanModify does not make an unrelated viewer an attendee', () => {
  assert.equal(
    googleCalendarEventPermissions({ accessRole: 'writer', event: { guestsCanModify: true } }).canModify,
    false,
  );
});

test('locked copies cannot move or resize but their organizer may still delete them', () => {
  assert.deepEqual(
    googleCalendarEventPermissions({
      accessRole: 'owner',
      event: { organizer: { self: true }, locked: true },
    }),
    { ...all, canModify: false },
  );
});

test('private events require private access even for delegated writers', () => {
  const source = { organizer: { self: true }, visibility: 'private' };
  assert.deepEqual(
    googleCalendarEventPermissions({ accessRole: 'writerWithoutPrivateAccess', event: source }),
    none,
  );
  assert.deepEqual(
    googleCalendarEventPermissions({
      accessRole: 'writerWithoutPrivateAccess',
      event: { ...source, visibility: 'default' },
    }),
    all,
  );
  assert.deepEqual(googleCalendarEventPermissions({ accessRole: 'writer', event: source }), all);
});

test('omitting permissions preserves existing consumer behavior', () => {
  const legacy = { id: 'legacy', title: 'Legacy', startDate: '2026-12-10', endDate: '2026-12-11' };
  assert.equal(canChangeEvents([{ event: legacy, dates: legacy }], [legacy]), true);
  assert.equal(eventDeletionAction(legacy), 'delete');
});

test('a mixed selection is rejected as one operation, including stale permissions and unloaded events', () => {
  const a = event('a');
  const b = event('b');
  const changes = [a, b].map((event) => ({
    event,
    dates: { startDate: '2026-12-11', endDate: '2026-12-12' },
  }));
  assert.equal(canChangeEvents(changes, [a, b]), true);
  assert.equal(canChangeEvents(changes, [a, event('b', readOnly)]), false);
  assert.equal(canChangeEvents(changes, [a]), false);
  assert.equal(canChangeEvents([], [a, b]), false);
});

test('series scope cannot change a protected sibling; original series order is respected', () => {
  const anchor = { ...event('anchor'), recurringEventId: 'series', originalStart: '2026-12-10' };
  const previous = {
    ...event('previous', readOnly),
    recurringEventId: 'series',
    originalStart: '2026-12-09',
  };
  const following = {
    ...event('following', readOnly),
    recurringEventId: 'series',
    originalStart: '2026-12-11',
  };
  const unrelated = { ...event('other', readOnly), recurringEventId: 'other-series' };
  assert.deepEqual(permittedRecurrenceScopes(anchor, [anchor, previous, unrelated], 'modify'), [
    'this',
    'following',
  ]);
  assert.deepEqual(permittedRecurrenceScopes(anchor, [anchor, following], 'modify'), ['this']);
  assert.deepEqual(permittedRecurrenceScopes(anchor, [anchor, following], 'delete'), ['this']);
  assert.deepEqual(permittedRecurrenceScopes(previous, [anchor, previous], 'modify'), []);
});

test('removing an invitation is occurrence-only and cannot become a series cancellation', () => {
  const invitation = { ...event('guest', guest), recurringEventId: 'series' };
  const deletion = { event: invitation, scope: 'this', action: 'remove' };
  assert.equal(canDeleteEvents([deletion], [invitation]), true);
  assert.equal(canDeleteEvents([{ ...deletion, scope: 'all' }], [invitation]), false);
  assert.equal(canDeleteEvents([{ ...deletion, action: 'delete' }], [invitation]), false);
});

test('deletion rechecks every member and rejects revoked rights and stale operation kinds', () => {
  const a = event('a');
  const b = event('b');
  const deletions = [a, b].map((event) => ({ event, scope: 'this', action: 'delete' }));
  assert.equal(canDeleteEvents(deletions, [a, b]), true);
  assert.equal(canDeleteEvents(deletions, [a, event('b', readOnly)]), false);
  assert.equal(canDeleteEvents(deletions, [a, event('b', guest)]), false);
  assert.equal(canDeleteEvents(deletions, [a]), false);
});

function renderCard(event, surface, selection = []) {
  return renderToString(
    createElement(EventBlock, {
      event,
      surface,
      day: '2026-12-10',
      now: undefined,
      formatEventTime: () => '10:00–11:00',
      onEventsChange() {},
      selectedEvents: selection,
      selectedEventIds: new Set(selection.map((event) => event.id)),
      onSelectedEventIdsChange() {},
      onEventSelect() {},
      allDayResizeStart: '2026-12-10',
      allDayResizeEnd: '2026-12-10',
      onAllDayResizePreview() {},
      move: { isPreview: () => false, isMoving: () => false },
    }),
  );
}

test('protected cards remain activatable without move or resize affordances in every surface', () => {
  const timed = {
    id: 'timed',
    title: 'Invitation',
    startDateTime: new Date('2026-12-10T10:00:00'),
    endDateTime: new Date('2026-12-10T11:00:00'),
    permissions: guest,
  };
  for (const [source, surface] of [
    [timed, 'time'],
    [timed, 'month'],
    [event('all-day', readOnly), 'all-day'],
    [event('all-day', readOnly), 'month'],
  ]) {
    const html = renderCard(source, surface);
    assert.match(html, /data-kona-readonly/);
    assert.match(html, /You cannot change this event/);
    assert.doesNotMatch(html, /data-draggable|data-kona-resize-edge|disabled=/);
    assert.match(html, /<button/);
  }
});

test('mixed selection disables group movement without blocking individual resize', () => {
  const a = event('a');
  const html = renderCard(a, 'all-day', [a, event('b', readOnly)]);
  assert.doesNotMatch(html, /data-draggable/);
  assert.match(html, /Selection includes events you cannot move/);
  assert.match(html, /data-kona-resize-edge/);
});
