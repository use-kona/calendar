import assert from 'node:assert/strict';
import { test } from 'node:test';
import { server } from './calendarServer.mjs';

const { dateAtMinute, eventsOnDay, plannedMinutesOnDay, withEventDates } =
  await server.ssrLoadModule('/src/views/eventDates.ts');
const { groupMoveChanges, moveEvent, moveTimedEventToAllDay } = await server.ssrLoadModule(
  '/src/views/eventMovement.ts',
);
const { resizeAllDayEvent, resizeTimedEvent } = await server.ssrLoadModule('/src/views/eventResize.ts');
const { scopedChanges, previewRecurringEdit } = await server.ssrLoadModule('/src/views/recurringChanges.ts');
const { createDatePeriods } = await server.ssrLoadModule('/src/views/datePeriods.ts');

const monday = '2026-12-07';
const tuesday = '2026-12-08';
const wednesday = '2026-12-09';
const holiday = { id: 'holiday', title: 'Holiday', startDate: monday, endDate: tuesday };

function timed(id, day, startMinute, endMinute) {
  return {
    id,
    title: id,
    startDateTime: dateAtMinute(day, startMinute),
    endDateTime: dateAtMinute(day, endMinute),
  };
}

test('planned time counts overlapping intervals once and clips both sides of the day', () => {
  const events = [
    holiday,
    timed('late', monday, 1380, 1500),
    timed('early', monday, -30, 60),
    timed('inside', monday, 10, 20),
    timed('overlap', monday, 45, 90),
  ];
  assert.equal(plannedMinutesOnDay(events, monday), 150);
  assert.equal(plannedMinutesOnDay(events, tuesday), 60);
  assert.deepEqual(eventsOnDay(events, tuesday), [events[1]]);
});

test('moving an overnight segment preserves the grabbed day and elapsed duration', () => {
  const night = timed('night', monday, 1380, 1500);
  assert.deepEqual(moveEvent(night, tuesday, wednesday, 60), {
    startDateTime: dateAtMinute(wednesday),
    endDateTime: dateAtMinute(wednesday, 120),
  });
  assert.deepEqual(moveTimedEventToAllDay(night, tuesday, wednesday), {
    startDate: tuesday,
    endDate: '2026-12-10',
  });
  assert.deepEqual(moveTimedEventToAllDay(timed('late', monday, 1380, 1440), monday, tuesday), {
    startDate: tuesday,
    endDate: wednesday,
  });
});

test('switching surfaces preserves the original recurring slot and discards obsolete date keys', () => {
  const series = { ...holiday, recurringEventId: 'days-off' };
  const timedEvent = withEventDates(series, moveEvent(series, monday, tuesday, 600));
  assert.equal('startDate' in timedEvent, false);
  assert.equal(timedEvent.originalStart, monday);
  assert.equal(timedEvent.endDateTime.getHours(), 11);
  const restored = withEventDates(timedEvent, moveTimedEventToAllDay(timedEvent, tuesday, wednesday));
  assert.equal('startDateTime' in restored, false);
  assert.equal(restored.originalStart, monday);
});

test('a time-only group move leaves all-day members in place', () => {
  const first = timed('first', monday, 600, 660);
  const second = timed('second', tuesday, 645, 675);
  const dates = moveEvent(first, monday, monday, 630);
  assert.deepEqual(groupMoveChanges(first, dates, [holiday, first, second]), [
    { event: first, dates },
    {
      event: second,
      dates: { startDateTime: dateAtMinute(tuesday, 675), endDateTime: dateAtMinute(tuesday, 705) },
    },
  ]);
});

test('resizing respects the minimum slot, exclusive end and unchanged edges', () => {
  const event = timed('meeting', monday, 600, 660);
  assert.equal(resizeTimedEvent(event, monday, 'start', 602), undefined);
  assert.equal(resizeTimedEvent(event, monday, 'start', 690).startDateTime.getMinutes(), 45);
  assert.equal(resizeTimedEvent(event, monday, 'end', 575).endDateTime.getMinutes(), 15);
  assert.deepEqual(resizeAllDayEvent(holiday, 'end', tuesday), { startDate: monday, endDate: wednesday });
  assert.equal(resizeAllDayEvent(holiday, 'start', tuesday), undefined);
});

test('following uses original slots and preserves each occurrence start on an end resize', () => {
  const event = { ...timed('anchor', tuesday, 600, 660), recurringEventId: 'sync' };
  const earlier = { ...event, id: 'earlier', originalStart: monday };
  const later = { ...timed('later', monday, 480, 510), originalStart: wednesday, recurringEventId: 'sync' };
  const dates = resizeTimedEvent(event, tuesday, 'end', 690);
  const changes = scopedChanges({ event, dates }, 'following', [earlier, event, later]);
  assert.deepEqual(
    changes.map((change) => change.event.id),
    ['anchor', 'later'],
  );
  assert.deepEqual(changes[1].dates, {
    startDateTime: later.startDateTime,
    endDateTime: dateAtMinute(monday, 540),
  });
});

test('work weeks clip weekend boundaries and skip weekends in both directions', () => {
  const periods = createDatePeriods('workday', 1);
  const fridayIndex = periods.indexOf('2026-12-11');
  assert.equal(periods.indexAtOrAfter('2026-12-12'), fridayIndex + 1);
  assert.equal(periods.dayAt(fridayIndex + 1), '2026-12-14');
  assert.equal(periods.dayAt(periods.indexOf(monday) - 1), '2026-12-04');
});

function useMadridTime(context) {
  const priorZone = process.env.TZ;
  process.env.TZ = 'Europe/Madrid';
  context.after(() => {
    if (priorZone === undefined) delete process.env.TZ;
    else process.env.TZ = priorZone;
  });
}

test('group moves preserve local start times and elapsed durations across daylight saving', (context) => {
  useMadridTime(context);

  const saturday = '2026-03-28';
  const sunday = '2026-03-29';
  const anchor = timed('anchor', saturday, 540, 600);
  const partner = timed('partner', saturday, 615, 660);
  const target = moveEvent(anchor, saturday, sunday, 555);
  const [, moved] = groupMoveChanges(anchor, target, [anchor, partner]);
  assert.deepEqual(moved.dates, {
    startDateTime: dateAtMinute(sunday, 630),
    endDateTime: dateAtMinute(sunday, 675),
  });
});

test('resizing within the repeated hour retains the original UTC offset', (context) => {
  useMadridTime(context);

  const event = {
    startDateTime: new Date('2026-10-25T02:00:00+01:00'),
    endDateTime: new Date('2026-10-25T02:45:00+01:00'),
  };
  const resized = resizeTimedEvent(event, '2026-10-25', 'start', 135);
  assert.equal(resized.startDateTime.toISOString(), '2026-10-25T01:15:00.000Z');
});

test('editor drafts preview the title, color and both endpoints only in the selected scope', () => {
  const series = [monday, tuesday, wednesday].map((day) => ({
    ...timed(day, day, 540, 600), recurringEventId: 'daily', originalStart: day,
  }));
  const anchor = series[1];
  const draft = {
    details: { title: 'Review', color: '#123456' },
    dates: { startDateTime: dateAtMinute(tuesday, 615), endDateTime: dateAtMinute(tuesday, 645) },
  };
  const events = [...series, holiday];
  for (const [scope, count] of [['this', 1], ['following', 2], ['all', 3]]) {
    const result = previewRecurringEdit(anchor, draft, scope, events);
    assert.equal(result.preview.eventIds.size, count);
    assert.equal(result.events.filter((event) => event.title === 'Review').length, count);
    assert.equal(result.events[3], holiday);
    for (const event of result.events.slice(0, 3)) {
      if (!result.preview.eventIds.has(event.id)) continue;
      assert.equal(event.color, '#123456');
      assert.deepEqual(event.startDateTime, dateAtMinute(event.id, 615));
      assert.deepEqual(event.endDateTime, dateAtMinute(event.id, 645));
    }
  }
  assert.equal(anchor.title, tuesday);
  assert.deepEqual(anchor.startDateTime, dateAtMinute(tuesday, 540));
});

test('title-only drafts preserve exceptions and all-day conversion respects original slots', () => {
  const anchor = { ...timed('one', monday, 540, 600), recurringEventId: 'daily' };
  const moved = { ...timed('two', monday, 660, 690), recurringEventId: 'daily', originalStart: tuesday };
  const events = [anchor, moved];
  const preview = (dates) => previewRecurringEdit(anchor, { details: { title: 'New' }, dates }, 'following', events);
  assert.deepEqual(preview(anchor).events[1], { ...moved, title: 'New' });
  const result = preview({ startDate: monday, endDate: tuesday });
  assert.equal(result.events[1].startDate, tuesday);
  assert.equal(result.events[1].endDate, wednesday);
  assert.ok(!('startDateTime' in result.events[1]));
  assert.deepEqual(preview(null).events, []);
});
