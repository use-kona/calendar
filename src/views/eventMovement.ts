import { addDays, daysBetween, toISODate } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';

import type {
  KonaCalendarEvent,
  KonaCalendarEventDates,
  KonaCalendarOccurrenceChange,
} from '../KonaCalendar.js';
import {
  type AllDayEventDates,
  dateAtMinute,
  eventDurationMs,
  millisecondsPerMinute,
  minuteOfDay,
  type TimedEventDates,
  timedRange,
} from './eventDates.js';

export type EventDragAction = 'move' | 'copy';

export function moveEvent(
  event: KonaCalendarEvent,
  fromDay: ISODate,
  toDay: ISODate,
  minute?: number,
): KonaCalendarEventDates | undefined {
  const dayOffset = daysBetween(fromDay, toDay);

  if ('startDate' in event) {
    if (minute !== undefined) {
      return timedRange(dateAtMinute(toDay, minute), 60 * millisecondsPerMinute);
    }
    if (dayOffset === 0) return;
    return { startDate: addDays(event.startDate, dayOffset), endDate: addDays(event.endDate, dayOffset) };
  }

  const originalStartMs = event.startDateTime.getTime();
  let start: Date;
  if (minute === undefined) {
    if (dayOffset === 0) return;
    start = new Date(event.startDateTime);
    start.setDate(start.getDate() + dayOffset);
  } else {
    const grabbedSegmentOffsetMs = Math.max(0, dateAtMinute(fromDay).getTime() - originalStartMs);
    start = new Date(dateAtMinute(toDay, minute).getTime() - grabbedSegmentOffsetMs);
  }

  if (start.getTime() === originalStartMs) return;
  return timedRange(start, eventDurationMs(event));
}

export function moveTimedEventToAllDay(
  event: TimedEventDates,
  fromDay: ISODate,
  toDay: ISODate,
): AllDayEventDates | undefined {
  const first = toISODate(event.startDateTime);
  const last = toISODate(new Date(event.endDateTime.getTime() - 1));
  if (!first || !last) return;

  const dayOffset = daysBetween(fromDay, toDay);
  return { startDate: addDays(first, dayOffset), endDate: addDays(last, dayOffset + 1) };
}

function startDay(dates: KonaCalendarEventDates) {
  return 'startDate' in dates ? dates.startDate : toISODate(dates.startDateTime)!;
}

export function originalDates(event: KonaCalendarEvent): KonaCalendarEventDates {
  return 'startDate' in event
    ? { startDate: event.startDate, endDate: event.endDate }
    : { startDateTime: event.startDateTime, endDateTime: event.endDateTime };
}

export function groupMoveChanges(
  anchor: KonaCalendarEvent,
  dates: KonaCalendarEventDates,
  group: readonly KonaCalendarEvent[],
  action: EventDragAction = 'move',
) {
  const from = startDay(anchor);
  const to = startDay(dates);
  const dayOffset = daysBetween(from, to);
  // Apply calendar days first so a move across a DST change preserves local times.
  const anchorAfterDayMove = moveEvent(anchor, from, to) ?? anchor;
  const timeOffsetMs =
    'startDateTime' in dates && 'startDateTime' in anchorAfterDayMove
      ? dates.startDateTime.getTime() - anchorAfterDayMove.startDateTime.getTime()
      : 0;

  const changes: KonaCalendarOccurrenceChange[] = [{ event: anchor, dates }];
  for (const event of group) {
    if (event.id === anchor.id) continue;
    const day = startDay(event);
    const destination = addDays(day, dayOffset);

    let moved: KonaCalendarEventDates | undefined;
    if ('startDateTime' in anchor && 'startDate' in dates && 'startDateTime' in event) {
      moved = moveTimedEventToAllDay(event, day, destination);
    } else if ('startDate' in anchor && 'startDateTime' in dates && 'startDate' in event) {
      moved = moveEvent(event, day, destination, minuteOfDay(dates.startDateTime));
    } else {
      moved = moveEvent(event, day, destination);
      const shifted = moved ?? event;
      if (timeOffsetMs && 'startDateTime' in shifted) {
        moved = {
          startDateTime: new Date(shifted.startDateTime.getTime() + timeOffsetMs),
          endDateTime: new Date(shifted.endDateTime.getTime() + timeOffsetMs),
        };
      }
    }
    if (moved) changes.push({ event, dates: moved });
    else if (action === 'copy') changes.push({ event, dates: originalDates(event) });
  }
  return changes;
}
