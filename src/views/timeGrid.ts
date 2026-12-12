import type { KonaCalendarVisibleHours } from '../KonaCalendar.js';
import { eventTimeStep, minutesPerDay } from './eventDates.js';

export const fullDayHours: KonaCalendarVisibleHours = { startMinute: 0, endMinute: minutesPerDay };

export function validVisibleHours({ startMinute, endMinute }: KonaCalendarVisibleHours) {
  return (
    Number.isInteger(startMinute) &&
    Number.isInteger(endMinute) &&
    startMinute >= 0 &&
    startMinute < endMinute &&
    endMinute <= minutesPerDay
  );
}

export function clipTimeSpan(
  { start, end }: { start: number; end: number },
  hours: KonaCalendarVisibleHours,
) {
  return { start: Math.max(start, hours.startMinute), end: Math.min(end, hours.endMinute) };
}

export function timePosition(minute: number, { startMinute, endMinute }: KonaCalendarVisibleHours) {
  return (minute - startMinute) / (endMinute - startMinute);
}

export function timeColumnHours(column: HTMLElement): KonaCalendarVisibleHours {
  return {
    startMinute: Number(column.dataset.konaStartMinute ?? 0),
    endMinute: Number(column.dataset.konaEndMinute ?? minutesPerDay),
  };
}

export function minuteAtPoint(
  y: number,
  { top, height }: DOMRect,
  { startMinute, endMinute }: KonaCalendarVisibleHours,
) {
  return startMinute + ((y - top) / height) * (endMinute - startMinute);
}

export function timeSlots({ startMinute, endMinute }: KonaCalendarVisibleHours) {
  return {
    first: Math.ceil(startMinute / eventTimeStep) * eventTimeStep,
    last: Math.floor(endMinute / eventTimeStep) * eventTimeStep,
  };
}

export function timeSpanPosition(
  { start, end }: { start: number; end: number },
  hours: KonaCalendarVisibleHours,
) {
  const top = timePosition(start, hours);
  const height = timePosition(end, hours) - top;
  return { top: `${top * 100}%`, height: `${height * 100}%` };
}
