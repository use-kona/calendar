import { addDays, type ISODate } from '@ui-sdk/core/date';
import type { KonaCalendarVisibleHours } from '../KonaCalendar.js';
import {
  dateAtMinute,
  minuteOfDay,
  minutesPerDay,
  eventTimeStep,
  millisecondsPerMinute,
  snapEventMinute,
  type ResizeEdge,
  type TimedEventDates,
  type AllDayEventDates,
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
  const repeatedSlot = new Date(+proposed + repeatedMinutes * millisecondsPerMinute);
  return repeatedMinutes > 0 && minuteOfDay(repeatedSlot) === minuteOfDay(proposed) ? repeatedSlot : proposed;
}

function resizeLimitMs(dates: TimedEventDates, resizingStart: boolean) {
  const { startDateTime, endDateTime } = dates;
  const stepMs = eventTimeStep * millisecondsPerMinute;
  const limit = new Date(resizingStart ? +endDateTime - stepMs : +startDateTime + stepMs);
  const remainderMs =
    (limit.getMinutes() % eventTimeStep) * millisecondsPerMinute +
    limit.getSeconds() * 1000 +
    limit.getMilliseconds();
  return resizingStart ? +limit - remainderMs : +limit + ((stepMs - remainderMs) % stepMs);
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
  const candidate = resolveRepeatedMinute(original, dateAtMinute(day, slot));

  const snappedLimit = resizeLimitMs(dates, resizingStart);
  const next = resizingStart ? Math.min(+candidate, snappedLimit) : Math.max(+candidate, snappedLimit);
  if (next === +original || next < +dateAtMinute(day) || next > +dateAtMinute(day, lastMinute)) return;

  return resizingStart
    ? { startDateTime: new Date(next), endDateTime }
    : { startDateTime, endDateTime: new Date(next) };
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
