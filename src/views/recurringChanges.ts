import { addDays, daysBetween, toISODate } from '@ui-sdk/core/date';

import type {
  KonaCalendarEvent,
  KonaCalendarOccurrenceChange,
  KonaCalendarRecurrenceScope,
  KonaCalendarRecurringEdit,
} from '../KonaCalendar.js';
import {
  dateAtMinute,
  eventDurationMs,
  eventTimeStep,
  millisecondsPerMinute,
  sameEventDates,
  timedRange,
  withEventDates,
} from './eventDates.js';
import type { TimedEventDates } from './eventDates.js';
import { groupMoveChanges } from './eventMovement.js';

function occurrenceStart(event: KonaCalendarEvent) {
  const start = event.originalStart ?? ('startDate' in event ? event.startDate : event.startDateTime);
  return typeof start === 'string' ? dateAtMinute(start).getTime() : start.getTime();
}

export function scopeIncludes(
  anchor: KonaCalendarEvent,
  event: KonaCalendarEvent,
  scope: KonaCalendarRecurrenceScope,
) {
  if (event.id === anchor.id) return true;
  if (scope === 'this' || !anchor.recurringEventId || event.recurringEventId !== anchor.recurringEventId) {
    return false;
  }

  return scope === 'all' || occurrenceStart(event) >= occurrenceStart(anchor);
}

function retimeOccurrence(
  original: TimedEventDates,
  edited: TimedEventDates,
  occurrence: TimedEventDates,
): TimedEventDates {
  const minimumDurationMs = eventTimeStep * millisecondsPerMinute;
  if (edited.startDateTime.getTime() === original.startDateTime.getTime()) {
    // An end-only resize leaves this occurrence's start in place.
    const deltaMs = edited.endDateTime.getTime() - original.endDateTime.getTime();
    const durationMs = Math.max(minimumDurationMs, eventDurationMs(occurrence) + deltaMs);
    return timedRange(occurrence.startDateTime, durationMs);
  }

  const daysApart = daysBetween(toISODate(original.startDateTime)!, toISODate(occurrence.startDateTime)!);
  const startDateTime = new Date(edited.startDateTime);
  if (daysApart) startDateTime.setDate(startDateTime.getDate() + daysApart);
  if (edited.endDateTime.getTime() === original.endDateTime.getTime()) {
    const earliestEndMs = startDateTime.getTime() + minimumDurationMs;
    return {
      startDateTime,
      endDateTime: new Date(Math.max(earliestEndMs, occurrence.endDateTime.getTime())),
    };
  }
  return timedRange(startDateTime, eventDurationMs(occurrence));
}

export function scopedChanges(
  change: KonaCalendarOccurrenceChange,
  scope: KonaCalendarRecurrenceScope,
  events: readonly KonaCalendarEvent[],
) {
  const { event, dates } = change;
  if (scope === 'this') return [change];
  const siblings = events.filter((other) => other.id !== event.id && scopeIncludes(event, other, scope));
  const changes = [change];
  const remaining: KonaCalendarEvent[] = [];
  for (const sibling of siblings) {
    if ('startDateTime' in event && 'startDateTime' in dates && 'startDateTime' in sibling) {
      changes.push({ event: sibling, dates: retimeOccurrence(event, dates, sibling) });
    } else {
      remaining.push(sibling);
    }
  }
  if (!remaining.length) return changes;

  const moves = new Map(groupMoveChanges(event, dates, remaining).map((item) => [item.event.id, item.dates]));
  const dayDelta =
    'startDate' in dates && 'startDate' in event
      ? daysBetween(dates.startDate, dates.endDate) - daysBetween(event.startDate, event.endDate)
      : 0;
  for (const sibling of remaining) {
    const moved = moves.get(sibling.id);
    const range = moved ?? sibling;
    if (dayDelta && 'startDate' in range) {
      const end = addDays(range.endDate, dayDelta);
      changes.push({
        event: sibling,
        dates: {
          startDate: range.startDate,
          endDate: end > range.startDate ? end : addDays(range.startDate, 1),
        },
      });
    } else if (moved) {
      changes.push({ event: sibling, dates: moved });
    }
  }
  return changes;
}

function occurrenceDay(event: KonaCalendarEvent) {
  return toISODate(new Date(occurrenceStart(event)))!;
}

function shiftDays(date: Date, offset: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + offset);
  return result;
}

// A form can change both endpoints at once, unlike a drag or single-edge resize.
export function previewRecurringEdit(
  anchor: KonaCalendarEvent,
  draft: KonaCalendarRecurringEdit,
  scope: KonaCalendarRecurrenceScope,
  events: readonly KonaCalendarEvent[],
) {
  const { dates, details } = draft;
  const reschedule = dates && !sameEventDates(anchor, dates);
  const anchorDay = occurrenceDay(anchor);
  const eventIds = new Set<string>();
  const projected: KonaCalendarEvent[] = [];
  for (const event of events) {
    if (!scopeIncludes(anchor, event, scope)) {
      projected.push(event);
      continue;
    }
    eventIds.add(event.id);
    if (dates === null) continue;
    const updated = { ...event, ...details };
    if (!dates || !reschedule) {
      projected.push(updated);
      continue;
    }
    const offset = daysBetween(anchorDay, occurrenceDay(event));
    const shifted =
      'startDate' in dates
        ? { startDate: addDays(dates.startDate, offset), endDate: addDays(dates.endDate, offset) }
        : {
            startDateTime: shiftDays(dates.startDateTime, offset),
            endDateTime: shiftDays(dates.endDateTime, offset),
          };
    projected.push(withEventDates(updated, shifted));
  }
  return { events: projected, preview: { action: 'edit' as const, editSourceId: anchor.id, eventIds } };
}
