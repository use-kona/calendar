import { addDays, daysBetween, toISODate } from '@ui-sdk/core/date';
import type { KonaCalendarEvent, KonaCalendarOccurrenceChange, KonaCalendarRecurrenceScope } from '../KonaCalendar.js';
import { dateAtMinute, eventTimeStep, groupMoveChanges } from './eventDates.js';
import type { TimedEventDates } from './eventDates.js';

function occurrenceStart(event: KonaCalendarEvent) {
  const start = event.originalStart ?? ('startDate' in event ? event.startDate : event.startDateTime);
  return typeof start === 'string' ? +dateAtMinute(start) : +start;
}

export function scopeIncludes(anchor: KonaCalendarEvent, event: KonaCalendarEvent, scope: KonaCalendarRecurrenceScope) {
  return event.id === anchor.id || (scope !== 'this' && !!anchor.recurringEventId && event.recurringEventId === anchor.recurringEventId
    && (scope === 'all' || occurrenceStart(event) >= occurrenceStart(anchor)));
}

function retimeOccurrence(original: TimedEventDates, edited: TimedEventDates, occurrence: TimedEventDates): TimedEventDates {
  const minimumDuration = eventTimeStep * 60_000;
  if (+edited.startDateTime === +original.startDateTime) {
    // An end-only resize leaves this occurrence's start in place.
    const delta = +edited.endDateTime - +original.endDateTime;
    return {
      startDateTime: occurrence.startDateTime,
      endDateTime: new Date(Math.max(+occurrence.startDateTime + minimumDuration, +occurrence.endDateTime + delta)),
    };
  }

  const daysApart = daysBetween(toISODate(original.startDateTime)!, toISODate(occurrence.startDateTime)!);
  const startDateTime = new Date(edited.startDateTime);
  if (daysApart) startDateTime.setDate(startDateTime.getDate() + daysApart);
  if (+edited.endDateTime === +original.endDateTime) {
    return { startDateTime, endDateTime: new Date(Math.max(+startDateTime + minimumDuration, +occurrence.endDateTime)) };
  }
  const duration = +occurrence.endDateTime - +occurrence.startDateTime;
  return { startDateTime, endDateTime: new Date(+startDateTime + duration) };
}

export function scopedChanges(change: KonaCalendarOccurrenceChange, scope: KonaCalendarRecurrenceScope, events: readonly KonaCalendarEvent[]) {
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

  const moves = new Map(groupMoveChanges(event, dates, remaining).map(item => [item.event.id, item.dates]));
  const dayDelta = 'startDate' in dates && 'startDate' in event
    ? daysBetween(dates.startDate, dates.endDate) - daysBetween(event.startDate, event.endDate) : 0;
  for (const sibling of remaining) {
    const moved = moves.get(sibling.id);
    const range = moved ?? sibling;
    if (dayDelta && 'startDate' in range) {
      const end = addDays(range.endDate, dayDelta);
      changes.push({ event: sibling, dates: { startDate: range.startDate, endDate: end > range.startDate ? end : addDays(range.startDate, 1) } });
    } else if (moved) {
      changes.push({ event: sibling, dates: moved });
    }
  }
  return changes;
}
