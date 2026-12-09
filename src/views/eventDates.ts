import { addDays, daysBetween, toISODate } from '@ui-sdk/core/date';
import type { ISODate } from '@ui-sdk/core/date';
import type { KonaCalendarEvent, KonaCalendarOccurrenceChange, KonaCalendarEventDates } from '../KonaCalendar.js';

export const minutesPerDay = 24 * 60;
export const eventTimeStep = 15;
const millisecondsPerMinute = 60_000;

export type TimedEventDates = Extract<KonaCalendarEventDates, { startDateTime: Date }>;
export type AllDayEventDates = Extract<KonaCalendarEventDates, { startDate: ISODate }>;
export type AllDayResizePreview = { id: string; dates: AllDayEventDates };
export type ResizeEdge = 'start' | 'end';

export function withEventDates(event: KonaCalendarEvent, dates: KonaCalendarEventDates): KonaCalendarEvent {
  if ('startDate' in event) {
    const { startDate, endDate, ...details } = event;
    return { ...details, originalStart: details.originalStart ?? (details.recurringEventId ? startDate : undefined), ...dates };
  }
  const { startDateTime, endDateTime, ...details } = event;
  return { ...details, originalStart: details.originalStart ?? (details.recurringEventId ? startDateTime : undefined), ...dates };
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

function eventElapsedPercent(dates: KonaCalendarEventDates, now: Date | undefined) {
  if (!now) return '0%';
  const start = 'startDate' in dates ? dateAtMinute(dates.startDate) : dates.startDateTime;
  const end = 'endDate' in dates ? dateAtMinute(dates.endDate) : dates.endDateTime;
  if (now >= end) return '100%';
  if (now <= start) return '0%';
  return `${100 * (+now - +start) / (+end - +start)}%`;
}

export function eventProgressStyle(dates: KonaCalendarEventDates, now: Date | undefined) {
  const elapsed = eventElapsedPercent(dates, now);
  return {
    '--kona-event-elapsed': elapsed,
    '--kona-event-text-opacity': elapsed === '100%' ? '0.76' : '1',
  };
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

export function resizeTimedEvent(
  dates: TimedEventDates,
  day: ISODate,
  edge: ResizeEdge,
  minute: number,
): TimedEventDates | undefined {
  const { startDateTime, endDateTime } = dates;
  const resizingStart = edge === 'start';
  const original = resizingStart ? startDateTime : endDateTime;
  const lastMinute = resizingStart ? minutesPerDay - eventTimeStep : minutesPerDay;
  const slot = Math.min(lastMinute, Math.max(0, snapEventMinute(minute)));
  const proposed = dateAtMinute(day, slot);
  const repeatedMinutes = original.getTimezoneOffset() - proposed.getTimezoneOffset();
  const repeatedSlot = new Date(+proposed + repeatedMinutes * millisecondsPerMinute);
  const candidate = repeatedMinutes > 0 && minuteOfDay(repeatedSlot) === minuteOfDay(proposed)
    ? repeatedSlot : proposed;

  const step = eventTimeStep * millisecondsPerMinute;
  const limit = new Date(resizingStart ? +endDateTime - step : +startDateTime + step);
  const remainder = (limit.getMinutes() % eventTimeStep) * millisecondsPerMinute
    + limit.getSeconds() * 1000 + limit.getMilliseconds();
  const snappedLimit = resizingStart ? +limit - remainder : +limit + (step - remainder) % step;
  const next = resizingStart ? Math.min(+candidate, snappedLimit) : Math.max(+candidate, snappedLimit);
  if (next === +original || next < +dateAtMinute(day) || next > +dateAtMinute(day, lastMinute)) return;

  return resizingStart
    ? { startDateTime: new Date(next), endDateTime }
    : { startDateTime, endDateTime: new Date(next) };
}

export function resizeAllDayEvent(dates: AllDayEventDates, edge: ResizeEdge, day: ISODate): AllDayEventDates | undefined {
  const { startDate, endDate } = dates;
  if (edge === 'start') {
    const next = day < endDate ? day : addDays(endDate, -1);
    if (next !== startDate) return { startDate: next, endDate };
  } else {
    const next = day < startDate ? addDays(startDate, 1) : addDays(day, 1);
    if (next !== endDate) return { startDate, endDate: next };
  }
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
  const dayStart = +dateAtMinute(day);
  const dayEnd = +dateAtMinute(day, minutesPerDay);
  const intervals = [];
  for (const event of events) {
    if ('startDate' in event) continue;
    const start = Math.max(+event.startDateTime, dayStart);
    const end = Math.min(+event.endDateTime, dayEnd);
    if (start < end) intervals.push({ start, end });
  }
  intervals.sort((a, b) => a.start - b.start);

  let total = 0;
  let coveredUntil = dayStart;
  for (const { start, end } of intervals) {
    if (end > coveredUntil) {
      total += end - Math.max(start, coveredUntil);
      coveredUntil = end;
    }
  }
  return Math.round(total / millisecondsPerMinute);
}

export function moveEvent(
  event: KonaCalendarEvent,
  fromDay: ISODate,
  toDay: ISODate,
  minute?: number,
): KonaCalendarEventDates | undefined {
  const offset = daysBetween(fromDay, toDay);

  if ('startDate' in event) {
    if (minute !== undefined) {
      const startDateTime = dateAtMinute(toDay, minute);
      return { startDateTime, endDateTime: new Date(+startDateTime + 60 * millisecondsPerMinute) };
    }
    if (offset === 0) return;
    return { startDate: addDays(event.startDate, offset), endDate: addDays(event.endDate, offset) };
  }

  let start: Date;
  if (minute === undefined) {
    if (offset === 0) return;
    start = new Date(event.startDateTime);
    start.setDate(start.getDate() + offset);
  } else {
    const previousPartStart = Math.max(+dateAtMinute(fromDay), +event.startDateTime);
    const partOffset = previousPartStart - +event.startDateTime;
    start = new Date(+dateAtMinute(toDay, minute) - partOffset);
  }

  if (+start === +event.startDateTime) return;
  return {
    startDateTime: start,
    endDateTime: new Date(+start + (+event.endDateTime - +event.startDateTime)),
  };
}

export function moveTimedEventToAllDay(event: TimedEventDates, fromDay: ISODate, toDay: ISODate): AllDayEventDates | undefined {
  const first = toISODate(event.startDateTime);
  const last = toISODate(new Date(+event.endDateTime - 1));
  if (!first || !last) return;
  const offset = daysBetween(fromDay, toDay);
  return { startDate: addDays(first, offset), endDate: addDays(last, offset + 1) };
}

function startDay(dates: KonaCalendarEventDates) {
  return 'startDate' in dates ? dates.startDate : toISODate(dates.startDateTime)!;
}

export function groupMoveChanges(anchor: KonaCalendarEvent, dates: KonaCalendarEventDates, group: readonly KonaCalendarEvent[]) {
  const from = startDay(anchor);
  const to = startDay(dates);
  const dayOffset = daysBetween(from, to);
  // Apply calendar days first so a move across a DST change preserves local times.
  const anchorAfterDayMove = moveEvent(anchor, from, to) ?? anchor;
  const timeOffset = 'startDateTime' in dates && 'startDateTime' in anchorAfterDayMove
    ? +dates.startDateTime - +anchorAfterDayMove.startDateTime : 0;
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
      if (timeOffset && 'startDateTime' in shifted) {
        moved = {
          startDateTime: new Date(+shifted.startDateTime + timeOffset),
          endDateTime: new Date(+shifted.endDateTime + timeOffset),
        };
      }
    }
    if (moved) changes.push({ event, dates: moved });
  }
  return changes;
}
