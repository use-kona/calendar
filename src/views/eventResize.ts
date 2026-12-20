import { addDays, type ISODate } from '@ui-sdk/core/date';

import type { KonaCalendarVisibleHours } from '../KonaCalendar.js';
import {
  type AllDayEventDates,
  dateAtMinute,
  eventTimeStep,
  millisecondsPerMinute,
  minuteOfDay,
  minutesPerDay,
  type ResizeEdge,
  snapEventMinute,
  type TimedEventDates,
} from './eventDates.js';

export function timedResizeEdges(
  dates: TimedEventDates | undefined,
  dayStart: Date,
  dayEnd: Date,
  hours: KonaCalendarVisibleHours,
) {
  const startsOnDay = dates && dates.startDateTime >= dayStart;
  const startMinute = startsOnDay ? minuteOfDay(dates.startDateTime) : 0;
  const endMinute = dates && dates.endDateTime < dayEnd ? minuteOfDay(dates.endDateTime) : minutesPerDay;

  return {
    startMinute,
    endMinute,
    resizeStart: !!startsOnDay && startMinute >= hours.startMinute,
    resizeEnd: !!dates && dates.endDateTime <= dayEnd && endMinute <= hours.endMinute,
  };
}

// During a fall-back transition, keep a dragged edge in the same occurrence of the repeated hour.
function resolveRepeatedMinute(original: Date, proposed: Date) {
  const repeatedMinutes = original.getTimezoneOffset() - proposed.getTimezoneOffset();
  const repeatedSlot = new Date(proposed.getTime() + repeatedMinutes * millisecondsPerMinute);
  return repeatedMinutes > 0 && minuteOfDay(repeatedSlot) === minuteOfDay(proposed) ? repeatedSlot : proposed;
}

function resizeLimitMs(dates: TimedEventDates, resizingStart: boolean) {
  const { startDateTime, endDateTime } = dates;
  const stepMs = eventTimeStep * millisecondsPerMinute;
  const limitMs = resizingStart ? endDateTime.getTime() - stepMs : startDateTime.getTime() + stepMs;
  const limit = new Date(limitMs);
  const remainderMs =
    (limit.getMinutes() % eventTimeStep) * millisecondsPerMinute +
    limit.getSeconds() * 1000 +
    limit.getMilliseconds();
  return resizingStart ? limitMs - remainderMs : limitMs + ((stepMs - remainderMs) % stepMs);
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
  const candidateMs = resolveRepeatedMinute(original, dateAtMinute(day, slot)).getTime();

  const limitMs = resizeLimitMs(dates, resizingStart);
  const nextMs = resizingStart ? Math.min(candidateMs, limitMs) : Math.max(candidateMs, limitMs);
  if (nextMs === original.getTime()) return;
  if (nextMs < dateAtMinute(day).getTime() || nextMs > dateAtMinute(day, lastMinute).getTime()) return;

  return resizingStart
    ? { startDateTime: new Date(nextMs), endDateTime }
    : { startDateTime, endDateTime: new Date(nextMs) };
}

export function resizeAllDayEvent(
  dates: AllDayEventDates,
  edge: ResizeEdge,
  day: ISODate,
): AllDayEventDates | undefined {
  const { startDate, endDate } = dates;
  if (edge === 'start') {
    const next = day < endDate ? day : addDays(endDate, -1);
    if (next !== startDate) return { startDate: next, endDate };
  } else {
    const next = day < startDate ? addDays(startDate, 1) : addDays(day, 1);
    if (next !== endDate) return { startDate, endDate: next };
  }
}
