import { addDays } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';

import type { KonaCalendarEvent, KonaCalendarEventDates } from '../KonaCalendar.js';

export const minutesPerDay = 24 * 60;
export const eventTimeStep = 15;
export const millisecondsPerMinute = 60_000;

export type TimedEventDates = Extract<KonaCalendarEventDates, { startDateTime: Date }>;
export type AllDayEventDates = Extract<KonaCalendarEventDates, { startDate: ISODate }>;
export type AllDayResizePreview = { id: string; dates: AllDayEventDates };
export type ResizeEdge = 'start' | 'end';

export function eventDurationMs({ startDateTime, endDateTime }: TimedEventDates) {
  return endDateTime.getTime() - startDateTime.getTime();
}

export function timedRange(startDateTime: Date, durationMs: number): TimedEventDates {
  return { startDateTime, endDateTime: new Date(startDateTime.getTime() + durationMs) };
}

export function sameEventDates(first?: KonaCalendarEventDates, second?: KonaCalendarEventDates) {
  if (!first || !second) return first === second;
  if ('startDate' in first) {
    return 'startDate' in second && first.startDate === second.startDate && first.endDate === second.endDate;
  }

  return (
    'startDateTime' in second &&
    first.startDateTime.getTime() === second.startDateTime.getTime() &&
    first.endDateTime.getTime() === second.endDateTime.getTime()
  );
}

export function withEventDates(event: KonaCalendarEvent, dates: KonaCalendarEventDates): KonaCalendarEvent {
  const originalSlot = 'startDate' in event ? event.startDate : event.startDateTime;
  const originalStart = event.originalStart ?? (event.recurringEventId ? originalSlot : undefined);

  // A move can switch between timed and all-day ranges. Remove the old pair of keys.
  if ('startDate' in event) {
    const { startDate, endDate, ...details } = event;
    return { ...details, originalStart, ...dates };
  }

  const { startDateTime, endDateTime, ...details } = event;
  return { ...details, originalStart, ...dates };
}

export function snapEventMinute(minute: number) {
  return Math.round(minute / eventTimeStep) * eventTimeStep;
}

export function dateAtMinute(day: ISODate, minute = 0) {
  const date = new Date(`${day}T00:00:00`);
  date.setHours(0, minute, 0, 0);
  return date;
}

export function minuteOfDay(date: Date) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

export function timedRangeOverlaps(dates: TimedEventDates, start: Date, end: Date) {
  const { startDateTime, endDateTime } = dates;
  return startDateTime < end && start < endDateTime && startDateTime < endDateTime;
}

export function timedEventSpan(dates: TimedEventDates, dayStart: Date, dayEnd: Date) {
  const start = dates.startDateTime <= dayStart ? 0 : minuteOfDay(dates.startDateTime);
  const end = dates.endDateTime >= dayEnd ? minutesPerDay : minuteOfDay(dates.endDateTime);
  return { start, end: Math.max(start + 1, end) };
}

export function eventsOnDay(events: readonly KonaCalendarEvent[], day: ISODate) {
  const start = dateAtMinute(day);
  const end = dateAtMinute(addDays(day, 1));

  return events.filter((event) => {
    if ('startDate' in event) return event.startDate <= day && day < event.endDate;
    return timedRangeOverlaps(event, start, end);
  });
}

export function plannedMinutesOnDay(events: readonly KonaCalendarEvent[], day: ISODate) {
  const dayStart = dateAtMinute(day).getTime();
  const dayEnd = dateAtMinute(day, minutesPerDay).getTime();

  const intervals = [];
  for (const event of events) {
    if ('startDate' in event) continue;
    const start = Math.max(event.startDateTime.getTime(), dayStart);
    const end = Math.min(event.endDateTime.getTime(), dayEnd);
    if (start < end) intervals.push({ start, end });
  }

  intervals.sort((a, b) => a.start - b.start);

  let totalMs = 0;
  let coveredUntil = dayStart;
  for (const { start, end } of intervals) {
    if (end > coveredUntil) {
      totalMs += end - Math.max(start, coveredUntil);
      coveredUntil = end;
    }
  }

  return Math.round(totalMs / millisecondsPerMinute);
}
